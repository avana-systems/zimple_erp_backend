import { registerAs } from '@nestjs/config';

export interface SchedulerConfig {
  /** false turns every cron job off (e.g. on all but one instance, or in tests). Manual runs still work. */
  enabled: boolean;
  /** Time zone the cron expressions are read in. Each business's "today" still uses its own time zone. */
  timeZone: string;
}

export default registerAs('scheduler', (): SchedulerConfig => ({
  enabled: (process.env.SCHEDULER_ENABLED ?? 'true').toLowerCase() !== 'false',
  timeZone: process.env.SCHEDULER_TIME_ZONE ?? 'Asia/Kolkata',
}));
