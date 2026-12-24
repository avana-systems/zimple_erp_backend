import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { DatabaseConfig } from '../config/database.config';
import { Sequelize } from 'sequelize-typescript';
import { APPLICATION_NAME, hardenPgClient, installTransactionRetry, isSafeToRetry, isUsableConnection, keepAliveSocketFactory } from './pg-resilience';

@Module({
  imports: [
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const db = config.getOrThrow<DatabaseConfig>('database');

        return {
          dialect: 'postgres',
          host: db.host,
          port: db.port,
          username: db.username,
          password: db.password,
          database: db.name,
          schema: db.schema,
          logging: db.logging ? console.log : false,
          pool: { max: db.poolMax, min: db.poolMin, acquire: 30000, idle: db.poolIdleMs, validate: isUsableConnection },
          // Connection drops are detected fast and recovered from (see pg-resilience.ts): reads and never-sent queries
          // are re-run on a fresh connection, transactions that lost their connection before COMMIT are re-run whole.
          // An arrow function: retry-as-promised calls a matcher only when `err instanceof matcher` throws (no prototype).
          retry: { max: 3, match: [(err: Error) => isSafeToRetry(err)], backoffBase: 200, backoffExponent: 2 },
          hooks: {
            // Runs on the Sequelize instance before its first connection, so before any transaction can start.
            beforeConnect(this: Sequelize) {
              installTransactionRetry(this);
            },
            afterConnect: (connection: unknown) => hardenPgClient(connection),
          },
          dialectOptions: {
            ...(db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {}),
            // A dropped socket mid-transaction otherwise leaves the session "idle in transaction" on the server
            // (RDS default: 1 day) holding its locks: every later business-code / bill-number allocation for
            // that business / table (pg_advisory_xact_lock) then hangs. These make it end and fail instead.
            // Keepalive with a short first-probe delay (pg's own keepAlive would use the OS default of 2 h): see keepAliveSocketFactory.
            keepAlive: false,
            ...(db.keepAliveDelayMs > 0 && { stream: keepAliveSocketFactory(db.keepAliveDelayMs) }),
            ...(db.statementTimeoutMs > 0 && { statement_timeout: db.statementTimeoutMs }),
            ...(db.queryTimeoutMs > 0 && { query_timeout: db.queryTimeoutMs }),
            // A stalled TCP/TLS connect fails fast (the pool then tries a fresh one) instead of using up the
            // 30 s acquire budget; the name makes the app's sessions identifiable in pg_stat_activity.
            connectionTimeoutMillis: 15_000,
            application_name: APPLICATION_NAME,
            ...(db.idleInTransactionTimeoutMs > 0 && { idle_in_transaction_session_timeout: db.idleInTransactionTimeoutMs }),
            ...(db.lockTimeoutMs > 0 && { lock_timeout: db.lockTimeoutMs }),
          },
          // Models registered via SequelizeModule.forFeature() are picked up automatically.
          autoLoadModels: true,
          // Schema is owned by sequelize-cli migrations — never auto-sync.
          synchronize: false,
          define: {
            underscored: true,
            timestamps: true,
            paranoid: false, // opt in per model with @Table({ paranoid: true }) + @DeletedAt
            createdAt: 'created_at',
            updatedAt: 'updated_at',
          },
        };
      },
    }),
  ],
})
export class DatabaseModule {}
