import { registerAs } from '@nestjs/config';

export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
  schema: string;
  ssl: boolean;
  logging: boolean;
  poolMax: number;
  poolMin: number;
  /** Server ends a session left idle inside a transaction (client dropped mid-request) and frees its locks. 0 = off. */
  idleInTransactionTimeoutMs: number;
  /** A statement waiting this long for a row lock fails (503, retry) instead of hanging. 0 = off. */
  lockTimeoutMs: number;
}

const ms = (value: string | undefined, fallback: number) => {
  const n = parseInt(value ?? '', 10);

  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export default registerAs(
  'database',
  (): DatabaseConfig => ({
    host: process.env.DB_HOST ?? 'localhost',
    port: parseInt(process.env.DB_PORT ?? '5432', 10),
    username: process.env.DB_USERNAME ?? 'postgres',
    password: process.env.DB_PASSWORD ?? 'postgres',
    name: process.env.DB_NAME ?? 'zimple',
    schema: process.env.DB_SCHEMA ?? 'public',
    ssl: process.env.DB_SSL === 'true',
    logging: process.env.DB_LOGGING === 'true',
    poolMax: parseInt(process.env.DB_POOL_MAX ?? '10', 10),
    poolMin: parseInt(process.env.DB_POOL_MIN ?? '0', 10),
    idleInTransactionTimeoutMs: ms(process.env.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS, 60_000),
    lockTimeoutMs: ms(process.env.DB_LOCK_TIMEOUT_MS, 30_000),
  }),
);
