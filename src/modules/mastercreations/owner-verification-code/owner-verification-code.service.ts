import { BadRequestException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { hmac, numericOtp, safeEqual } from '../../../common/utils/crypto.util';
import { AuthConfig } from '../../../config/auth.config';
import { NotificationService } from '../../notification/notification.service';
import { IssueOtpInput, OtpPurpose } from './owner-verification-code.interface';
import { OwnerVerificationCodeModel } from './owner-verification-code.model';

/** Issues and verifies one-time codes. Internal service — no HTTP endpoints of its own. */
@Injectable()
export class OwnerVerificationCodeService {
  private readonly auth: AuthConfig;
  private readonly logger = new Logger(OwnerVerificationCodeService.name);

  constructor(
    @InjectModel(OwnerVerificationCodeModel) private readonly codeModel: typeof OwnerVerificationCodeModel,
    private readonly notifications: NotificationService,
    config: ConfigService,
  ) {
    this.auth = config.getOrThrow<AuthConfig>('auth');

    if (this.auth.otpMasterCode) {
      this.logger.warn('OTP_MASTER_CODE is on: the master code is accepted for every OTP. Never enable this in production.');
    } else if (this.auth.otpMasterCodeBlocked) {
      this.logger.error('OTP_MASTER_CODE is set but ignored because NODE_ENV=production. Remove it from the production environment.');
    }
  }

  /**
   * Creates and sends a new code. Older unused codes for the same target+purpose are expired,
   * and a resend within OTP_RESEND_COOLDOWN_SEC is rejected with 429 + retry_after_sec.
   */
  async issue({ purpose, channel, target, ownerId = null, whatsappTo, via }: IssueOtpInput): Promise<void> {
    const latest = await this.codeModel.findOne({
      where: { target, purpose },
      order: [['created_at', 'DESC']],
    });

    if (latest) {
      const elapsedSec = (Date.now() - latest.created_at.getTime()) / 1000;

      if (elapsedSec < this.auth.otpResendCooldownSec) {
        throw new HttpException(
          {
            message: 'Please wait before requesting another code',
            details: { code: 'OTP_COOLDOWN', retry_after_sec: Math.ceil(this.auth.otpResendCooldownSec - elapsedSec) },
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const now = new Date();

    await this.codeModel.update(
      { expires_at: now },
      { where: { target, purpose, consumed_at: null, expires_at: { [Op.gt]: now } } },
    );

    const code = numericOtp(6);

    await this.codeModel.create({
      purpose,
      channel,
      target,
      owner_id: ownerId,
      code_hash: this.hash(target, purpose, code),
      max_attempts: this.auth.otpMaxAttempts,
      expires_at: new Date(now.getTime() + this.auth.otpTtlMin * 60_000),
    });

    await this.notifications.sendOtp(channel, target, purpose, code, this.auth.otpTtlMin, { whatsappTo, via });
  }

  /**
   * Consumes the code if valid; otherwise counts the attempt and throws a generic 400.
   * With OTP_MASTER_CODE on (never in production) the master code also passes, but only for a code that was
   * actually issued and is still open, so cooldowns, expiry and attempt limits behave as normal.
   */
  async verify(purpose: OtpPurpose, target: string, code: string): Promise<OwnerVerificationCodeModel> {
    const record = await this.codeModel.findOne({
      where: { target, purpose, consumed_at: null, expires_at: { [Op.gt]: new Date() } },
      order: [['created_at', 'DESC']],
    });

    const invalid = new BadRequestException({ message: 'Invalid or expired code', details: { code: 'OTP_INVALID' } });

    if (!record || record.attempts >= record.max_attempts) throw invalid;

    const master = this.auth.otpMasterCode;

    if (!safeEqual(record.code_hash, this.hash(target, purpose, code)) && !(master && safeEqual(code, master))) {
      await record.increment('attempts');
      throw invalid;
    }

    // Conditional update guards against two concurrent requests consuming the same code.
    const [affected] = await this.codeModel.update(
      { consumed_at: new Date() },
      { where: { id: record.id, consumed_at: null } },
    );

    if (affected === 0) throw invalid;

    return record;
  }

  /** Binding target + purpose into the hash stops a code for one flow being replayed in another. */
  private hash(target: string, purpose: OtpPurpose, code: string): string {
    return hmac(`${purpose}:${target}:${code}`, this.auth.encryptionKey);
  }
}
