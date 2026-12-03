import { Inject, Injectable, Logger } from '@nestjs/common';
import { NOTIFICATION_PROVIDER, NotificationProvider, OtpPurposeLabel } from './notification.interface';

const OTP_SUBJECTS: Record<OtpPurposeLabel, string> = {
  email_verification: 'Verify your email',
  mobile_verification: 'Verify your mobile number',
  password_reset: 'Reset your password',
};

/** Composes user-facing messages; delivery is delegated to the bound NotificationProvider. */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(@Inject(NOTIFICATION_PROVIDER) private readonly provider: NotificationProvider) {}

  async sendOtp(channel: 'email' | 'sms', to: string, purpose: OtpPurposeLabel, code: string, ttlMin: number) {
    const text = `Your Zimple ${OTP_SUBJECTS[purpose].toLowerCase()} code is ${code}. It expires in ${ttlMin} minutes. Do not share it with anyone.`;

    await this.safely(() =>
      channel === 'email'
        ? this.provider.sendEmail({ to, subject: OTP_SUBJECTS[purpose], text })
        : this.provider.sendSms({ to, text }),
    );
  }

  async sendSecurityAlert(email: string, subject: string, text: string) {
    await this.safely(() => this.provider.sendEmail({ to: email, subject, text }));
  }

  /** A failed delivery must not fail the auth request (and must not reveal whether an account exists). */
  private async safely(send: () => Promise<void>) {
    try {
      await send();
    } catch (err) {
      this.logger.error('Notification delivery failed', err instanceof Error ? err.stack : String(err));
    }
  }
}
