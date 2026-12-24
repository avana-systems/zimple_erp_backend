import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ActorPermissionModule } from './common/auth/actor-permission.service';
import { BusinessSeedModule } from './common/business-seed/business-seed.registry';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformResponseInterceptor } from './common/interceptors/transform-response.interceptor';
import { ScheduleModule } from '@nestjs/schedule';
import { appConfig, authConfig, databaseConfig, einvoiceConfig, mediaConfig, schedulerConfig, smsConfig, validateEnv, whatsappConfig } from './config';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { PermissionGuard } from './modules/mastercreations/employee-role-scope/permission.guard';
import { JwtAuthGuard } from './modules/mastercreations/owner-session/jwt-auth.guard';
import { ModulesModule } from './modules/modules.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [appConfig, databaseConfig, authConfig, einvoiceConfig, smsConfig, whatsappConfig, schedulerConfig, mediaConfig],
      validate: validateEnv,
    }),
    // Default per-IP limit (THROTTLE_LIMIT per minute, default 120); auth routes tighten it with @Throttle().
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT ?? 120) }] }),
    // Cron jobs (@Cron in the feature modules); each job also checks SCHEDULER_ENABLED.
    ScheduleModule.forRoot(),
    DatabaseModule,
    BusinessSeedModule,
    ActorPermissionModule,
    HealthModule,
    ModulesModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Guards run in this order: rate limit, authentication (skip with @Public()), then @RequirePermission checks.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
  ],
})
export class AppModule {}
