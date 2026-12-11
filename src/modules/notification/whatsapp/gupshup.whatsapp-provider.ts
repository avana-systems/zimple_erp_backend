import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GupshupConfig, WhatsAppConfig } from '../../../config/whatsapp.config';
import { WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from './whatsapp.interface';

export class GupshupError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number | null,
  ) {
    super(message);
  }
}

/**
 * Gupshup WhatsApp API (https://api.gupshup.io/wa/api/v1): plain text via /msg, approved templates via /template/msg.
 * Dry-run while no real API key is configured: the message is logged and nothing leaves the server.
 */
@Injectable()
export class GupshupWhatsAppProvider implements WhatsAppProvider {
  readonly name = 'gupshup';
  private readonly logger = new Logger('Gupshup');
  private readonly config: GupshupConfig;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<WhatsAppConfig>('whatsapp').gupshup;

    if (this.config.dryRun) {
      this.logger.warn('GUPSHUP_API_KEY is not set (dummy key): WhatsApp messages are logged, not sent');
    }
  }

  async send({ to, text, template }: WhatsAppMessage): Promise<WhatsAppSendResult> {
    const templateId = template ? this.config.templates[template.key] : undefined;
    const destination = to.replace(/\D/g, '');

    if (this.config.dryRun) {
      this.logger.log(`[DRY RUN] to=${destination}${templateId ? ` template=${templateId} params=${JSON.stringify(template!.params)}` : ''}\n${text}`);

      return { provider: this.name, status: 'dry_run', message_id: null, template_used: !!templateId };
    }

    const form = new URLSearchParams({ channel: 'whatsapp', source: this.config.source, destination, 'src.name': this.config.appName });

    if (templateId) form.set('template', JSON.stringify({ id: templateId, params: template!.params }));
    else form.set('message', JSON.stringify({ type: 'text', text }));

    const response = await fetch(`${this.config.baseUrl}/${templateId ? 'template/msg' : 'msg'}`, {
      method: 'POST',
      headers: { apikey: this.config.apiKey, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form,
      signal: AbortSignal.timeout(this.config.timeoutMs),
    }).catch((err: unknown) => {
      throw new GupshupError(`Gupshup unreachable: ${err instanceof Error ? err.message : String(err)}`, null);
    });

    const body = (await response.json().catch(() => null)) as { status?: string; messageId?: string; message?: string } | null;

    if (!response.ok || body?.status !== 'submitted') {
      throw new GupshupError(`Gupshup rejected the message (${response.status}): ${body?.message ?? body?.status ?? 'no body'}`, response.status);
    }

    return { provider: this.name, status: 'submitted', message_id: body.messageId ?? null, template_used: !!templateId };
  }
}
