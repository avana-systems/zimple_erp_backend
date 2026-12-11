import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GupshupSmsConfig, SmsConfig } from '../../../config/sms.config';
import { SmsMessage } from '../notification.interface';
import { SmsProvider, SmsSendResult } from './sms.interface';

export class GupshupSmsError extends Error {
  constructor(
    message: string,
    readonly httpStatus: number | null,
  ) {
    super(message);
  }
}

interface GupshupSmsResponse {
  response?: { id?: string; phone?: string; details?: string; status?: string };
}

/**
 * Gupshup Enterprise SMS (GatewayAPI, method=SendMessage) with the DLT parameters Indian operators require
 * (sender id, principal entity id, content template id). Dry-run while no real password is configured.
 */
@Injectable()
export class GupshupSmsProvider implements SmsProvider {
  readonly name = 'gupshup';
  private readonly logger = new Logger('GupshupSms');
  private readonly config: GupshupSmsConfig;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<SmsConfig>('sms').gupshup;

    if (this.config.dryRun) {
      this.logger.warn('GUPSHUP_SMS_PASSWORD is not set (dummy value): SMS are logged, not sent');
    }
  }

  async send({ to, text, templateId }: SmsMessage): Promise<SmsSendResult> {
    const sendTo = to.replace(/\D/g, '');

    if (this.config.dryRun) {
      // The SMS text (it carries OTPs) goes to the log on purpose: dry-run exists for local development.
      this.logger.log(`[SMS DRY RUN] to=${sendTo}${templateId ? ` dlt_template=${templateId}` : ''} ${text}`);

      return { provider: this.name, status: 'dry_run', message_id: null };
    }

    const form = new URLSearchParams({
      method: 'SendMessage',
      v: '1.1',
      format: 'json',
      auth_scheme: 'plain',
      userid: this.config.userId,
      password: this.config.password,
      send_to: sendTo,
      msg: text,
      msg_type: 'TEXT',
      mask: this.config.senderId,
    });

    if (this.config.principalEntityId) form.set('principalEntityId', this.config.principalEntityId);
    if (templateId) form.set('dltTemplateId', templateId);

    const response = await fetch(this.config.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: form,
      signal: AbortSignal.timeout(this.config.timeoutMs),
    }).catch((err: unknown) => {
      throw new GupshupSmsError(`Gupshup SMS unreachable: ${err instanceof Error ? err.message : String(err)}`, null);
    });

    const body = (await response.json().catch(() => null)) as GupshupSmsResponse | null;

    if (!response.ok || body?.response?.status !== 'success') {
      throw new GupshupSmsError(
        `Gupshup SMS rejected the message (${response.status}): ${body?.response?.details || body?.response?.id || body?.response?.status || 'no body'}`,
        response.status,
      );
    }

    return { provider: this.name, status: 'submitted', message_id: body.response.id ?? null };
  }
}
