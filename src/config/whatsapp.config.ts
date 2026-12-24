import { registerAs } from '@nestjs/config';

/** Placeholder shipped in .env.example. While the key is empty or still this value, Gupshup runs in dry-run mode. */
export const GUPSHUP_DUMMY_API_KEY = 'dummy-gupshup-api-key';

/** Logical message templates the app sends outside the 24-hour customer-service window. */
export const WHATSAPP_TEMPLATE_KEYS = ['otp', 'birthday_greeting', 'anniversary_greeting', 'customer_statement', 'quotation', 'proforma'] as const;
export type WhatsAppTemplateKey = (typeof WHATSAPP_TEMPLATE_KEYS)[number];

export interface GupshupConfig {
  apiKey: string;
  /** Registered WhatsApp Business number, digits only with country code (e.g. 917834811114). */
  source: string;
  /** Gupshup app name (src.name). */
  appName: string;
  baseUrl: string;
  timeoutMs: number;
  /** true when no real key is set: messages are logged, never sent. */
  dryRun: boolean;
  /** Approved Gupshup template ids per logical template; a missing id falls back to a plain text message. */
  templates: Partial<Record<WhatsAppTemplateKey, string>>;
}

export interface WhatsAppConfig {
  /** Which WhatsAppProvider to use: "gupshup" (default) or "log". New gateways register under their own name. */
  provider: string;
  gupshup: GupshupConfig;
}

export default registerAs('whatsapp', (): WhatsAppConfig => {
  const apiKey = (process.env.GUPSHUP_API_KEY ?? GUPSHUP_DUMMY_API_KEY).trim();

  return {
    provider: (process.env.WHATSAPP_PROVIDER ?? 'gupshup').trim().toLowerCase(),
    gupshup: {
      apiKey,
      source: (process.env.GUPSHUP_SOURCE_NUMBER ?? '917834811114').replace(/\D/g, ''),
      appName: process.env.GUPSHUP_APP_NAME ?? 'ZimpleERP',
      baseUrl: (process.env.GUPSHUP_BASE_URL ?? 'https://api.gupshup.io/wa/api/v1').replace(/\/+$/, ''),
      timeoutMs: parseInt(process.env.GUPSHUP_TIMEOUT_MS ?? '10000', 10),
      dryRun: !apiKey || apiKey === GUPSHUP_DUMMY_API_KEY,
      templates: {
        // Authentication-category template whose only parameter is the code.
        otp: process.env.GUPSHUP_TEMPLATE_OTP || undefined,
        birthday_greeting: process.env.GUPSHUP_TEMPLATE_BIRTHDAY || undefined,
        anniversary_greeting: process.env.GUPSHUP_TEMPLATE_ANNIVERSARY || undefined,
        customer_statement: process.env.GUPSHUP_TEMPLATE_STATEMENT || undefined,
        quotation: process.env.GUPSHUP_TEMPLATE_QUOTATION || undefined,
        proforma: process.env.GUPSHUP_TEMPLATE_PROFORMA || undefined,
      },
    },
  };
});
