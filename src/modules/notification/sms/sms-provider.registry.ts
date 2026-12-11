import { Type } from '@nestjs/common';
import { GupshupSmsProvider } from './gupshup.sms-provider';
import { LogSmsProvider } from './log.sms-provider';
import { SmsProvider } from './sms.interface';

/** Gateways by SMS_PROVIDER name. Register a new gateway class here. */
export const SMS_PROVIDERS: Record<string, Type<SmsProvider>> = {
  gupshup: GupshupSmsProvider,
  log: LogSmsProvider,
};
