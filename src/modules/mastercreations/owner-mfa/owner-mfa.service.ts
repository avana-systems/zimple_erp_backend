import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { Sequelize } from 'sequelize-typescript';
import { Transaction } from 'sequelize';
import { decrypt, encrypt, hmac, recoveryCode } from '../../../common/utils/crypto.util';
import { AuthConfig } from '../../../config/auth.config';
import { NotificationService } from '../../notification/notification.service';
import { OwnerMasterModel } from '../owner-master/owner-master.model';
import { OwnerMasterService } from '../owner-master/owner-master.service';
import { MfaSetupResult, MfaStatus } from './owner-mfa.interface';
import { OwnerMfaRecoveryCodeModel } from './owner-mfa.model';

const RECOVERY_CODE_COUNT = 10;

// Accept the previous/next 30s step to tolerate phone clock drift.
authenticator.options = { window: 1 };

@Injectable()
export class OwnerMfaService {
  private readonly auth: AuthConfig;

  constructor(
    @InjectModel(OwnerMfaRecoveryCodeModel) private readonly recoveryModel: typeof OwnerMfaRecoveryCodeModel,
    private readonly owners: OwnerMasterService,
    private readonly notifications: NotificationService,
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    this.auth = config.getOrThrow<AuthConfig>('auth');
  }

  async status(ownerId: string): Promise<MfaStatus> {
    const owner = await this.getOwner(ownerId);
    const remaining = owner.mfa_enabled
      ? await this.recoveryModel.count({ where: { owner_id: ownerId, consumed_at: null } })
      : 0;

    return { enabled: owner.mfa_enabled, method: owner.mfa_enabled ? 'totp' : null, recovery_codes_remaining: remaining };
  }

  /** Step 1: create a pending secret and return it as text + QR for the authenticator app. */
  async beginSetup(ownerId: string): Promise<MfaSetupResult> {
    const owner = await this.getOwner(ownerId);

    if (owner.mfa_enabled) throw new ConflictException('Two-factor authentication is already enabled');

    const secret = authenticator.generateSecret();
    const account = owner.email ?? owner.mobile ?? owner.id;
    const otpauthUrl = authenticator.keyuri(account, this.auth.totpIssuer, secret);

    await owner.update({ mfa_secret_enc: encrypt(secret, this.auth.encryptionKey) });

    return { secret, otpauth_url: otpauthUrl, qr_code_data_url: await QRCode.toDataURL(otpauthUrl) };
  }

  /** Step 2: confirm the first code from the app, switch 2FA on and hand out recovery codes once. */
  async enable(ownerId: string, code: string) {
    const owner = await this.getOwner(ownerId);

    if (owner.mfa_enabled) throw new ConflictException('Two-factor authentication is already enabled');
    if (!owner.mfa_secret_enc) throw new BadRequestException('Start 2FA setup first');
    if (!this.checkTotp(owner, code)) throw new BadRequestException({ message: 'Invalid code', details: { code: 'MFA_CODE_INVALID' } });

    const codes = await this.sequelize.transaction(async (transaction) => {
      await owner.update({ mfa_enabled: true }, { transaction });

      return this.replaceRecoveryCodes(owner.id, transaction);
    });

    if (owner.email) {
      await this.notifications.sendSecurityAlert(
        owner.email,
        'Two-factor authentication enabled',
        'Two-factor authentication was turned on for your Zimple account. If this was not you, reset your password immediately.',
      );
    }

    return { enabled: true, recovery_codes: codes };
  }

  async disable(ownerId: string, password: string, code: string) {
    const owner = await this.getOwner(ownerId);

    if (!owner.mfa_enabled) throw new BadRequestException('Two-factor authentication is not enabled');
    await this.assertPasswordAndCode(owner, password, code);

    await this.sequelize.transaction(async (transaction) => {
      await owner.update({ mfa_enabled: false, mfa_secret_enc: null }, { transaction });
      await this.recoveryModel.destroy({ where: { owner_id: owner.id }, transaction });
    });

    if (owner.email) {
      await this.notifications.sendSecurityAlert(
        owner.email,
        'Two-factor authentication disabled',
        'Two-factor authentication was turned off for your Zimple account. If this was not you, reset your password immediately.',
      );
    }

    return { enabled: false };
  }

  async regenerateRecoveryCodes(ownerId: string, password: string, code: string) {
    const owner = await this.getOwner(ownerId);

    if (!owner.mfa_enabled) throw new BadRequestException('Two-factor authentication is not enabled');
    await this.assertPasswordAndCode(owner, password, code);

    return { recovery_codes: await this.sequelize.transaction((t) => this.replaceRecoveryCodes(owner.id, t)) };
  }

  /** Used at login: accepts a 6-digit TOTP or an unused recovery code (which is then consumed). */
  async verifyLoginCode(owner: OwnerMasterModel, code: string): Promise<boolean> {
    const cleaned = code.trim().toLowerCase();

    if (/^\d{6}$/.test(cleaned)) return this.checkTotp(owner, cleaned);

    const [affected] = await this.recoveryModel.update(
      { consumed_at: new Date() },
      { where: { owner_id: owner.id, code_hash: hmac(cleaned, this.auth.encryptionKey), consumed_at: null } },
    );

    return affected > 0;
  }

  private checkTotp(owner: OwnerMasterModel, code: string): boolean {
    if (!owner.mfa_secret_enc) return false;

    return authenticator.check(code.trim(), decrypt(owner.mfa_secret_enc, this.auth.encryptionKey));
  }

  private async assertPasswordAndCode(owner: OwnerMasterModel, password: string, code: string) {
    if (!(await this.owners.verifyPassword(owner, password))) throw new UnauthorizedException('Incorrect password');
    if (!(await this.verifyLoginCode(owner, code))) {
      throw new BadRequestException({ message: 'Invalid code', details: { code: 'MFA_CODE_INVALID' } });
    }
  }

  private async replaceRecoveryCodes(ownerId: string, transaction: Transaction): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, recoveryCode);

    await this.recoveryModel.destroy({ where: { owner_id: ownerId }, transaction });
    await this.recoveryModel.bulkCreate(
      codes.map((c) => ({ owner_id: ownerId, code_hash: hmac(c, this.auth.encryptionKey) })),
      { transaction },
    );

    return codes;
  }

  private getOwner(ownerId: string): Promise<OwnerMasterModel> {
    return this.owners.getById(ownerId);
  }
}
