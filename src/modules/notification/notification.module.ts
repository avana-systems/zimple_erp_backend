import { Global, Module } from '@nestjs/common';
import { LogNotificationProvider } from './log-notification.provider';
import { NOTIFICATION_PROVIDER } from './notification.interface';
import { NotificationService } from './notification.service';

/** Internal module (no HTTP endpoints) — available everywhere via @Global(). */
@Global()
@Module({
  providers: [
    // Swap useClass (or switch on NOTIFICATION_PROVIDER env) when a real transport is added.
    { provide: NOTIFICATION_PROVIDER, useClass: LogNotificationProvider },
    NotificationService,
  ],
  exports: [NotificationService],
})
export class NotificationModule {}
