import { Injectable, Logger } from '@nestjs/common';
import { WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from './whatsapp.interface';

/** Development gateway: prints WhatsApp messages to the server log. */
@Injectable()
export class LogWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'log';
  private readonly logger = new Logger('WhatsApp');

  async send({ to, text, template }: WhatsAppMessage): Promise<WhatsAppSendResult> {
    this.logger.log(`[WHATSAPP] to=${to}${template ? ` template=${template.key}` : ''}\n${text}`);

    return { provider: this.name, status: 'logged', message_id: null, template_used: false };
  }
}
