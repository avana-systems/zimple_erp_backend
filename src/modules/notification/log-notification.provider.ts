import { Injectable, Logger } from '@nestjs/common';
import { EmailMessage, NotificationProvider, SmsMessage } from './notification.interface';

/** Development transport: prints messages (including OTPs) to the server log instead of sending them. */
@Injectable()
export class LogNotificationProvider implements NotificationProvider {
  private readonly logger = new Logger('Notification');

  async sendEmail({ to, subject, text }: EmailMessage): Promise<void> {
    this.logger.log(`[EMAIL] to=${to} subject="${subject}"\n${text}`);
  }

  async sendSms({ to, text }: SmsMessage): Promise<void> {
    this.logger.log(`[SMS] to=${to} ${text}`);
  }
}
