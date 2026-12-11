import { WhatsAppTemplateKey } from '../../../config/whatsapp.config';

export interface WhatsAppMessage {
  /** E.164, e.g. +919845012345 */
  to: string;
  /** Plain text; also the fallback when the gateway has no approved template for `template.key`. */
  text: string;
  /** Business-initiated messages (outside the 24-hour window) must use an approved template. */
  template?: { key: WhatsAppTemplateKey; params: string[] };
}

export interface WhatsAppSendResult {
  provider: string;
  /** submitted = accepted by the gateway; dry_run = logged only (no real credentials); logged = log provider */
  status: 'submitted' | 'dry_run' | 'logged';
  /** Gateway message id, for delivery receipts. */
  message_id: string | null;
  /** Whether a template was used (false = plain text). */
  template_used: boolean;
}

/**
 * A WhatsApp gateway. To add one (Meta Cloud API, Twilio, Interakt, …): implement this, add it to
 * WHATSAPP_PROVIDERS under a name, and set WHATSAPP_PROVIDER to that name. Throw on a failed send.
 */
export interface WhatsAppProvider {
  readonly name: string;
  send(message: WhatsAppMessage): Promise<WhatsAppSendResult>;
}

export const WHATSAPP_PROVIDER = Symbol('WHATSAPP_PROVIDER');
