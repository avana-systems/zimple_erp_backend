import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Sequelize } from 'sequelize-typescript';
import { RequestMeta } from '../../../common/auth/request-meta';
import { isEmail, toE164 } from '../../../common/utils/phone.util';
import { AuthConfig } from '../../../config/auth.config';
import { BusinessMasterService } from '../business-master/business-master.service';
import { OwnerStatus } from '../owner-master/owner-master.interface';
import { OwnerMasterModel } from '../owner-master/owner-master.model';
import { OwnerMasterService } from '../owner-master/owner-master.service';
import { NotificationService } from '../../notification/notification.service';
import { OwnerMfaService } from '../owner-mfa/owner-mfa.service';
import { OtpChannel, OtpPurpose } from '../owner-verification-code/owner-verification-code.interface';
import { OwnerVerificationCodeService } from '../owner-verification-code/owner-verification-code.service';
import { OwnerSessionService } from '../owner-session/owner-session.service';
import { LoginResult, MessageResult, MfaChallengeResult, SignupResult } from './owner-authentication.interface';
import {
  ForgotPasswordDto,
  LoginDto,
  LoginMfaDto,
  ResendOtpDto,
  ResetPasswordDto,
  SignupDto,
  VerifyEmailDto,
} from './owner-authentication.dto';

const GENERIC_RESET_MESSAGE = 'If an account exists for this login, a reset code has been sent.';

/** Sign-up, verification, login (+2FA step) and password recovery. */
@Injectable()
export class OwnerAuthenticationService {
  private readonly auth: AuthConfig;

  constructor(
    private readonly owners: OwnerMasterService,
    private readonly otp: OwnerVerificationCodeService,
    private readonly sessions: OwnerSessionService,
    private readonly mfa: OwnerMfaService,
    private readonly businesses: BusinessMasterService,
    private readonly notifications: NotificationService,
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    this.auth = config.getOrThrow<AuthConfig>('auth');
  }

  /** Owner sign-up: creates an unverified login and emails a verification OTP. */
  async signup(dto: SignupDto): Promise<SignupResult> {
    const mobile = dto.mobile ? toE164(dto.mobile) : null;

    if (dto.mobile && !mobile) throw new BadRequestException({ message: 'Invalid mobile number', details: { code: 'MOBILE_INVALID' } });

    if (mobile) {
      const byMobile = await this.owners.findByMobile(mobile);

      if (byMobile && byMobile.email !== dto.email) {
        throw new ConflictException({ message: 'This mobile number is already registered', details: { code: 'MOBILE_TAKEN' } });
      }
    }

    const passwordHash = await this.owners.hashPassword(dto.password);
    let owner = await this.owners.findByEmail(dto.email);

    if (owner && owner.status !== OwnerStatus.PendingVerification) {
      throw new ConflictException({ message: 'An account with this email already exists', details: { code: 'EMAIL_TAKEN' } });
    }

    if (owner) {
      // Unverified sign-up retried: take the latest details and send a fresh code.
      await owner.update({ first_name: dto.first_name, last_name: dto.last_name ?? null, mobile, password_hash: passwordHash, password_changed_at: new Date() });
    } else {
      owner = await this.owners.create({
        first_name: dto.first_name,
        last_name: dto.last_name ?? null,
        email: dto.email,
        mobile,
        password_hash: passwordHash,
        password_changed_at: new Date(),
        status: OwnerStatus.PendingVerification,
      });
    }

    await this.otp.issue({ purpose: OtpPurpose.EmailVerification, channel: 'email', target: dto.email, ownerId: owner.id });

    return {
      owner_id: owner.id,
      email: owner.email,
      verification: { channel: 'email' as const, expires_in_min: this.auth.otpTtlMin },
    };
  }

  /** OTP / Email Verification: activates the account and signs the owner in. */
  async verifyEmail(dto: VerifyEmailDto, meta: RequestMeta): Promise<LoginResult> {
    const owner = await this.owners.findByEmail(dto.email);

    if (!owner) throw new BadRequestException({ message: 'Invalid or expired code', details: { code: 'OTP_INVALID' } });

    await this.otp.verify(OtpPurpose.EmailVerification, dto.email, dto.code);
    await this.owners.markEmailVerified(owner);

    return this.completeLogin(owner, meta, dto.device_label);
  }

  /** Never reveals whether the email exists; only throttles (429) when a code was sent recently. */
  async resendOtp(dto: ResendOtpDto): Promise<MessageResult> {
    if (dto.purpose === 'password_reset') return this.forgotPassword({ identifier: dto.email });

    const owner = await this.owners.findByEmail(dto.email);

    if (owner?.status === OwnerStatus.PendingVerification) {
      await this.otp.issue({ purpose: OtpPurpose.EmailVerification, channel: 'email', target: dto.email, ownerId: owner.id });
    }

    return { message: 'If the account is awaiting verification, a new code has been sent.' };
  }

  async login(dto: LoginDto, meta: RequestMeta): Promise<LoginResult | MfaChallengeResult> {
    const owner = await this.owners.findByIdentifier(dto.identifier);

    if (owner && this.owners.isLocked(owner)) this.throwLocked(owner);

    const passwordOk = await this.owners.verifyPassword(owner, dto.password);

    if (!owner || !passwordOk) {
      if (owner) await this.owners.registerFailedLogin(owner);
      throw new UnauthorizedException({ message: 'Invalid login or password', details: { code: 'INVALID_CREDENTIALS' } });
    }

    this.assertCanSignIn(owner);

    if (owner.mfa_enabled) {
      return { mfa_required: true, mfa_token: await this.sessions.issueMfaChallenge(owner.id), expires_in: this.auth.mfaChallengeTtlSec };
    }

    return this.completeLogin(owner, meta, dto.device_label);
  }

  /** Two-Factor Authentication step of login. Failed codes count towards the lockout. */
  async loginWithMfa(dto: LoginMfaDto, meta: RequestMeta): Promise<LoginResult> {
    const ownerId = await this.sessions.verifyMfaChallenge(dto.mfa_token);
    const owner = await this.owners.findById(ownerId);

    if (!owner || !owner.mfa_enabled) throw new UnauthorizedException('Please log in again');
    if (this.owners.isLocked(owner)) this.throwLocked(owner);
    this.assertCanSignIn(owner);

    if (!(await this.mfa.verifyLoginCode(owner, dto.code))) {
      await this.owners.registerFailedLogin(owner);
      throw new UnauthorizedException({ message: 'Invalid authentication code', details: { code: 'MFA_CODE_INVALID' } });
    }

    return this.completeLogin(owner, meta, dto.device_label);
  }

  /** Forgot password: sends a reset code by email or SMS depending on the identifier. Always 200. */
  async forgotPassword(dto: ForgotPasswordDto): Promise<MessageResult> {
    const target = this.resolveTarget(dto.identifier);
    const owner = target ? await this.owners.findByIdentifier(dto.identifier) : null;

    if (target && owner && [OwnerStatus.Active, OwnerStatus.PendingVerification].includes(owner.status)) {
      try {
        await this.otp.issue({ purpose: OtpPurpose.PasswordReset, channel: target.channel, target: target.value, ownerId: owner.id });
      } catch (err) {
        // Swallow the cooldown so the response is identical whether or not the account exists.
        if (!(err instanceof HttpException && err.getStatus() === HttpStatus.TOO_MANY_REQUESTS)) throw err;
      }
    }

    return { message: GENERIC_RESET_MESSAGE };
  }

  /** Reset password with the emailed/SMS code; signs out every device. */
  async resetPassword(dto: ResetPasswordDto): Promise<MessageResult> {
    const target = this.resolveTarget(dto.identifier);
    const owner = target ? await this.owners.findByIdentifier(dto.identifier) : null;

    if (!target || !owner) throw new BadRequestException({ message: 'Invalid or expired code', details: { code: 'OTP_INVALID' } });

    await this.otp.verify(OtpPurpose.PasswordReset, target.value, dto.code);

    await this.sequelize.transaction(async (transaction) => {
      await this.owners.setPassword(owner, dto.new_password, transaction);

      // Receiving the code proves ownership of the email, so an unverified sign-up becomes verified.
      if (target.channel === 'email' && !owner.email_verified_at) {
        await owner.update({ email_verified_at: new Date(), status: OwnerStatus.Active }, { transaction });
      }

      await this.sessions.revokeAllFor(owner.id, 'password_reset', undefined, transaction);
    });

    if (owner.email) {
      await this.notifications.sendSecurityAlert(
        owner.email,
        'Your password was reset',
        'The password for your Zimple account was just reset and all devices were signed out. If this was not you, contact support immediately.',
      );
    }

    return { message: 'Password updated. Please sign in with your new password.' };
  }

  private async completeLogin(owner: OwnerMasterModel, meta: RequestMeta, deviceLabel?: string): Promise<LoginResult> {
    await this.owners.registerSuccessfulLogin(owner);

    const businesses = await this.businesses.listForOwner(owner.id);
    const only = businesses.length === 1 ? businesses[0] : null;
    const tokens = await this.sessions.createSession({
      principalId: owner.id,
      businessId: only?.id ?? null,
      deviceLabel,
      meta,
    });

    return { mfa_required: false, owner, tokens, businesses, active_business_id: only?.id ?? null };
  }

  private assertCanSignIn(owner: OwnerMasterModel) {
    if (owner.status === OwnerStatus.PendingVerification) {
      throw new ForbiddenException({
        message: 'Verify your email to continue',
        details: { code: 'EMAIL_NOT_VERIFIED', email: owner.email },
      });
    }

    if (owner.status !== OwnerStatus.Active) {
      throw new ForbiddenException({ message: 'This account is disabled', details: { code: 'ACCOUNT_DISABLED' } });
    }
  }

  private throwLocked(owner: OwnerMasterModel): never {
    throw new HttpException(
      {
        message: 'Too many failed attempts. Try again later or reset your password.',
        details: { code: 'ACCOUNT_LOCKED', locked_until: owner.locked_until },
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private resolveTarget(identifier: string): { channel: OtpChannel; value: string } | null {
    if (isEmail(identifier)) return { channel: 'email', value: identifier.trim().toLowerCase() };

    const mobile = toE164(identifier);

    return mobile ? { channel: 'sms', value: mobile } : null;
  }
}
