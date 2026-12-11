import { Global, Logger, Module, Type } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModuleRef } from '@nestjs/core';
import { SmsConfig } from '../../config/sms.config';
import { WhatsAppConfig } from '../../config/whatsapp.config';
import { LogNotificationProvider } from './log-notification.provider';
import { NOTIFICATION_PROVIDER } from './notification.interface';
import { NotificationService } from './notification.service';
import { SMS_PROVIDERS } from './sms/sms-provider.registry';
import { SMS_PROVIDER } from './sms/sms.interface';
import { WHATSAPP_PROVIDERS } from './whatsapp/whatsapp-provider.registry';
import { WHATSAPP_PROVIDER } from './whatsapp/whatsapp.interface';

/** Builds the gateway named in config from a registry; an unknown name stops the app at boot. */
const gateway = <T>(token: symbol, label: string, pick: (config: ConfigService) => string, registry: Record<string, Type<T>>) => ({
  provide: token,
  inject: [ConfigService, ModuleRef],
  useFactory: async (config: ConfigService, moduleRef: ModuleRef): Promise<T> => {
    const name = pick(config);
    const cls = registry[name];

    if (!cls) throw new Error(`Unknown ${label} "${name}". Registered: ${Object.keys(registry).join(', ')}`);

    new Logger('NotificationModule').log(`${label}: ${name}`);

    return moduleRef.create(cls);
  },
});

/** Internal module (no HTTP endpoints) — available everywhere via @Global(). */
@Global()
@Module({
  providers: [
    // Swap useClass (or switch on NOTIFICATION_PROVIDER env) when a real email transport is added.
    { provide: NOTIFICATION_PROVIDER, useClass: LogNotificationProvider },
    // SMS gateway chosen by SMS_PROVIDER (default gupshup); OTPs to mobiles go through it.
    gateway(SMS_PROVIDER, 'SMS_PROVIDER', (c) => c.getOrThrow<SmsConfig>('sms').provider, SMS_PROVIDERS),
    // WhatsApp gateway chosen by WHATSAPP_PROVIDER (default gupshup).
    gateway(WHATSAPP_PROVIDER, 'WHATSAPP_PROVIDER', (c) => c.getOrThrow<WhatsAppConfig>('whatsapp').provider, WHATSAPP_PROVIDERS),
    NotificationService,
  ],
  exports: [NotificationService, WHATSAPP_PROVIDER, SMS_PROVIDER],
})
export class NotificationModule {}
