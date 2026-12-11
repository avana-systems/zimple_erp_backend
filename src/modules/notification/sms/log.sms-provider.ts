import { Injectable, Logger } from '@nestjs/common';
import { SmsMessage } from '../notification.interface';
import { SmsProvider, SmsSendResult } from './sms.interface';

/** Development gateway: prints SMS (including OTPs) to the server log. */
@Injectable()
export class LogSmsProvider implements SmsProvider {
  readonly name = 'log';
  private readonly logger = new Logger('Sms');

  async send({ to, text }: SmsMessage): Promise<SmsSendResult> {
    this.logger.log(`[SMS] to=${to} ${text}`);

    return { provider: this.name, status: 'logged', message_id: null };
  }
}
