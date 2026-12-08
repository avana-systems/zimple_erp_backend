import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import * as bcrypt from 'bcryptjs';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { isEmail, toE164 } from '../../../common/utils/phone.util';
import { isUsername } from '../../../common/utils/username.util';
import { AuthConfig } from '../../../config/auth.config';
import { OwnerSessionService } from '../owner-session/owner-session.service';
import { NotificationService } from '../../notification/notification.service';
import { ChangePasswordDto, UpdateOwnerProfileDto } from './owner-master.dto';
import { ActiveBusinessSummary, IOwnerMasterCreation, OwnerStatus } from './owner-master.interface';
import { OwnerMasterModel } from './owner-master.model';

const BCRYPT_ROUNDS = 12;
// Compared against when the owner does not exist, so response time doesn't reveal valid logins.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', BCRYPT_ROUNDS);

/** Owner accounts: lookup, passwords, lockout, and the signed-in owner's own profile (/me). */
@Injectable()
export class OwnerMasterService {
  private readonly auth: AuthConfig;

  constructor(
    @InjectModel(OwnerMasterModel) private readonly ownerModel: typeof OwnerMasterModel,
    private readonly sessions: OwnerSessionService,
    private readonly notifications: NotificationService,
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    this.auth = config.getOrThrow<AuthConfig>('auth');
  }

  // ---------- lookup ----------

  findById(id: string, transaction?: Transaction): Promise<OwnerMasterModel | null> {
    return this.ownerModel.findByPk(id, { transaction });
  }

  async getById(id: string): Promise<OwnerMasterModel> {
    const owner = await this.findById(id);

    if (!owner) throw new NotFoundException('Owner not found');

    return owner;
  }

  findByEmail(email: string): Promise<OwnerMasterModel | null> {
    return this.ownerModel.findOne({ where: { email: email.trim().toLowerCase() } });
  }

  findByMobile(mobileE164: string): Promise<OwnerMasterModel | null> {
    return this.ownerModel.findOne({ where: { mobile: mobileE164 } });
  }

  findByUsername(username: string): Promise<OwnerMasterModel | null> {
    return this.ownerModel.findOne({ where: { username: username.trim().toLowerCase() } });
  }

  /** Login identifier may be an email, a mobile number or a username (usernames always start with a letter). */
  async findByIdentifier(identifier: string): Promise<OwnerMasterModel | null> {
    if (isEmail(identifier)) return this.findByEmail(identifier);

    const mobile = toE164(identifier);

    if (mobile) return this.findByMobile(mobile);

    return isUsername(identifier) ? this.findByUsername(identifier) : null;
  }

  create(data: IOwnerMasterCreation, transaction?: Transaction): Promise<OwnerMasterModel> {
    return this.ownerModel.create(data, { transaction });
  }

  // ---------- passwords & lockout ----------

  hashPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, BCRYPT_ROUNDS);
  }

  /** Always runs a bcrypt compare (dummy hash if no owner) to keep timing uniform. */
  verifyPassword(owner: OwnerMasterModel | null, plain: string): Promise<boolean> {
    return bcrypt.compare(plain, owner?.password_hash ?? DUMMY_HASH).then((ok) => ok && !!owner?.password_hash);
  }

  async setPassword(owner: OwnerMasterModel, plain: string, transaction?: Transaction): Promise<void> {
    await owner.update(
      {
        password_hash: await this.hashPassword(plain),
        password_changed_at: new Date(),
        failed_login_count: 0,
        locked_until: null,
      },
      { transaction },
    );
  }

  isLocked(owner: OwnerMasterModel): boolean {
    return !!owner.locked_until && owner.locked_until > new Date();
  }

  /** Counts a failed attempt; locks the account for LOGIN_LOCKOUT_MIN after LOGIN_MAX_ATTEMPTS. */
  async registerFailedLogin(owner: OwnerMasterModel): Promise<void> {
    const failed = owner.failed_login_count + 1;
    const lock = failed >= this.auth.loginMaxAttempts;

    await owner.update({
      failed_login_count: lock ? 0 : failed,
      locked_until: lock ? new Date(Date.now() + this.auth.lockoutMin * 60_000) : owner.locked_until,
    });
  }

  async registerSuccessfulLogin(owner: OwnerMasterModel): Promise<void> {
    await owner.update({ failed_login_count: 0, locked_until: null, last_login_at: new Date() });
  }

  async markEmailVerified(owner: OwnerMasterModel): Promise<void> {
    await owner.update({
      email_verified_at: new Date(),
      status: owner.status === OwnerStatus.PendingVerification ? OwnerStatus.Active : owner.status,
    });
  }

  // ---------- profile (/me) ----------

  /** Profile + security summary + the business the session is working in. */
  async me(auth: OwnerAuthUser) {
    const owner = await this.getById(auth.ownerId);

    return {
      owner,
      security: {
        mfa_enabled: owner.mfa_enabled,
        email_verified: !!owner.email_verified_at,
        mobile_verified: !!owner.mobile_verified_at,
        password_changed_at: owner.password_changed_at,
        last_login_at: owner.last_login_at,
      },
      active_business: auth.businessId ? await this.activeBusiness(auth.ownerId, auth.businessId) : null,
    };
  }

  async updateProfile(auth: OwnerAuthUser, dto: UpdateOwnerProfileDto): Promise<OwnerMasterModel> {
    const owner = await this.getById(auth.ownerId);

    if (dto.username && dto.username !== owner.username) {
      const taken = await this.findByUsername(dto.username);

      if (taken && taken.id !== owner.id) {
        throw new ConflictException({ message: 'This username is already taken', details: { code: 'USERNAME_TAKEN' } });
      }
    }

    const { is_whatsapp_same: isWhatsAppSame, whatsapp_number: whatsappNumber, ...profile } = dto;

    await owner.update({ ...profile, ...this.resolveWhatsApp(owner, isWhatsAppSame, whatsappNumber) });

    return owner;
  }

  /**
   * WhatsApp fields of a profile update. is_whatsapp_same=true copies the mobile number; a whatsapp_number
   * on its own switches the box off (or on, if it is the mobile number). Neither given: nothing changes.
   */
  private resolveWhatsApp(
    owner: OwnerMasterModel,
    isWhatsAppSame: boolean | undefined,
    whatsappNumber: string | undefined,
  ): Partial<Pick<OwnerMasterModel, 'whatsapp' | 'is_whatsapp_same'>> {
    if (isWhatsAppSame === true) return { is_whatsapp_same: true, whatsapp: owner.mobile };
    if (whatsappNumber === undefined) return {};

    const e164 = toE164(whatsappNumber);

    if (!e164) {
      throw new BadRequestException({ message: 'Invalid WhatsApp number', details: { code: 'WHATSAPP_INVALID', field: 'whatsapp_number' } });
    }

    return { whatsapp: e164, is_whatsapp_same: e164 === owner.mobile };
  }

  async changePassword(auth: OwnerAuthUser, dto: ChangePasswordDto) {
    const owner = await this.getById(auth.ownerId);

    if (!(await this.verifyPassword(owner, dto.current_password))) {
      throw new UnauthorizedException({ message: 'Current password is incorrect', details: { code: 'PASSWORD_INCORRECT' } });
    }

    if (dto.current_password === dto.new_password) {
      throw new BadRequestException('New password must be different from the current one');
    }

    let revoked = 0;

    await this.sequelize.transaction(async (transaction) => {
      await this.setPassword(owner, dto.new_password, transaction);

      if (dto.sign_out_other_sessions !== false) {
        revoked = await this.sessions.revokeAllFor(owner.id, 'password_changed', auth.sessionId, transaction);
      }
    });

    if (owner.email) {
      await this.notifications.sendSecurityAlert(
        owner.email,
        'Your password was changed',
        'The password for your Zimple account was just changed. If this was not you, reset it immediately.',
      );
    }

    return { message: 'Password changed', sessions_revoked: revoked };
  }

  /** Raw SQL keeps this module independent of the business-master module (which depends on this one). */
  private async activeBusiness(ownerId: string, businessId: string): Promise<ActiveBusinessSummary | null> {
    const [row] = await this.sequelize.query<ActiveBusinessSummary>(
      `SELECT id AS business_id, business_master_code, business_name, status
         FROM mastercreations.business_master WHERE id = $1 AND owner_id = $2`,
      { bind: [businessId, ownerId], type: QueryTypes.SELECT },
    );

    return row ?? null;
  }
}
