import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MobileOtpChannel, SmsConfig } from '../../config/sms.config';
import { NOTIFICATION_PROVIDER, NotificationProvider, OtpPurposeLabel } from './notification.interface';
import { SMS_PROVIDER, SmsProvider } from './sms/sms.interface';
import { WHATSAPP_PROVIDER, WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from './whatsapp/whatsapp.interface';

const OTP_SUBJECTS: Record<OtpPurposeLabel, string> = {
  email_verification: 'Verify your email',
  mobile_verification: 'Verify your mobile number',
  password_reset: 'Reset your password',
};

/** Composes user-facing messages; delivery is delegated to the bound NotificationProvider. */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @Inject(NOTIFICATION_PROVIDER) private readonly provider: NotificationProvider,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    config: ConfigService,
  ) {
    this.smsConfig = config.getOrThrow<SmsConfig>('sms');
  }

  private readonly smsConfig: SmsConfig;

  /** Name of the active WhatsApp gateway. */
  get whatsAppProvider(): string {
    return this.whatsapp.name;
  }

  /** Raw WhatsApp send: throws on failure (background jobs record the error and retry). */
  whatsApp(message: WhatsAppMessage): Promise<WhatsAppSendResult> {
    return this.whatsapp.send(message);
  }

  /**
   * Email OTPs go through the email transport. Mobile OTPs go over WhatsApp and/or SMS (Gupshup by default) per
   * OTP_MOBILE_CHANNELS / OTP_MOBILE_DELIVERY; `via` asks for one channel (honoured when it is enabled).
   * Returns the channels that accepted the code.
   */
  async sendOtp(
    channel: 'email' | 'sms',
    to: string,
    purpose: OtpPurposeLabel,
    code: string,
    ttlMin: number,
    mobile: { whatsappTo?: string | null; via?: MobileOtpChannel } = {},
  ): Promise<string[]> {
    if (channel === 'email') {
      const text = `Your Zimple ${OTP_SUBJECTS[purpose].toLowerCase()} code is ${code}. It expires in ${ttlMin} minutes. Do not share it with anyone.`;

      return (await this.safely(() => this.provider.sendEmail({ to, subject: OTP_SUBJECTS[purpose], text }))) ? ['email'] : [];
    }

    const { otpMobileChannels, otpMobileDelivery, otpText, gupshup } = this.smsConfig;
    const channels = mobile.via && otpMobileChannels.includes(mobile.via) ? [mobile.via] : otpMobileChannels;
    const text = otpText.replace(/\{code\}/g, code).replace(/\{minutes\}/g, String(ttlMin));
    const delivered: string[] = [];

    for (const ch of channels) {
      const ok = await this.safely(async () => {
        if (ch === 'whatsapp') {
          await this.whatsapp.send({ to: mobile.whatsappTo || to, text, template: { key: 'otp', params: [code] } });
        } else {
          await this.sms.send({ to, text, templateId: gupshup.otpTemplateId || undefined });
        }
      });

      if (ok) delivered.push(ch);
      if (ok && otpMobileDelivery === 'fallback') break;
    }

    return delivered;
  }

  async sendSecurityAlert(email: string, subject: string, text: string) {
    await this.safely(() => this.provider.sendEmail({ to: email, subject, text }));
  }

  /**
   * Business message the user asked to send (e.g. a customer statement). Unlike auth messages a failure is
   * reported to the caller (503 NOTIFICATION_FAILED), who can retry.
   */
  async sendWhatsApp(message: WhatsAppMessage): Promise<{ channel: 'whatsapp'; to: string } & WhatsAppSendResult> {
    try {
      return { channel: 'whatsapp', to: message.to, ...(await this.whatsapp.send(message)) };
    } catch (err) {
      this.logger.error('WhatsApp delivery failed', err instanceof Error ? err.stack : String(err));
      throw new ServiceUnavailableException({ message: 'WhatsApp message could not be sent; try again', details: { code: 'NOTIFICATION_FAILED' } });
    }
  }

  /** A failed delivery must not fail the auth request (and must not reveal whether an account exists). */
  private async safely(send: () => Promise<void>): Promise<boolean> {
    try {
      await send();

      return true;
    } catch (err) {
      this.logger.error('Notification delivery failed', err instanceof Error ? err.stack : String(err));

      return false;
    }
  }
}
