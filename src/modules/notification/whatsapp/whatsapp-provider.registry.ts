import { Type } from '@nestjs/common';
import { GupshupWhatsAppProvider } from './gupshup.whatsapp-provider';
import { LogWhatsAppProvider } from './log.whatsapp-provider';
import { WhatsAppProvider } from './whatsapp.interface';

/** Gateways by WHATSAPP_PROVIDER name. Register a new gateway class here. */
export const WHATSAPP_PROVIDERS: Record<string, Type<WhatsAppProvider>> = {
  gupshup: GupshupWhatsAppProvider,
  log: LogWhatsAppProvider,
};
