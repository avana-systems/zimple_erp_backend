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
  /** A pooled connection idle this long is closed. Longer = fewer reconnects (each a TLS handshake); keepalive guards idle ones. */
  poolIdleMs: number;
  /** Server ends a session left idle inside a transaction (client dropped mid-request) and frees its locks. 0 = off. */
  idleInTransactionTimeoutMs: number;
  /** A statement waiting this long for a row lock fails (503, retry) instead of hanging. 0 = off. */
  lockTimeoutMs: number;
  /** Server cancels a statement running this long (503 DB_STATEMENT_TIMEOUT, retry). 0 = off. */
  statementTimeoutMs: number;
  /**
   * Client gives up on a query with no answer this long (dead socket the network dropped silently) and drops the connection.
   * Keep it above statementTimeoutMs, so a slow query is cancelled by the server first. 0 = off.
   */
  queryTimeoutMs: number;
  /** Idle time before TCP keepalive probes start; a dead idle connection is found ~10 s after it. */
  keepAliveDelayMs: number;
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
    poolIdleMs: ms(process.env.DB_POOL_IDLE_MS, 30_000),
    idleInTransactionTimeoutMs: ms(process.env.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS, 60_000),
    lockTimeoutMs: ms(process.env.DB_LOCK_TIMEOUT_MS, 30_000),
    statementTimeoutMs: ms(process.env.DB_STATEMENT_TIMEOUT_MS, 60_000),
    queryTimeoutMs: ms(process.env.DB_QUERY_TIMEOUT_MS, 75_000),
    keepAliveDelayMs: ms(process.env.DB_KEEPALIVE_DELAY_MS, 10_000),
  }),
);
