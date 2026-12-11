import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule } from '@nestjs/sequelize';
import { DatabaseConfig } from '../config/database.config';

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
          pool: { max: db.poolMax, min: db.poolMin, acquire: 30000, idle: 10000 },
          dialectOptions: {
            ...(db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {}),
            // A dropped socket mid-transaction otherwise leaves the session "idle in transaction" on the server
            // (RDS default: 1 day) holding its locks: every later business-code / bill-number allocation for
            // that business / table (pg_advisory_xact_lock) then hangs. These make it end and fail instead.
            keepAlive: true,
            // A stalled TCP/TLS connect fails fast (the pool then tries a fresh one) instead of using up the
            // 30 s acquire budget; the name makes the app's sessions identifiable in pg_stat_activity.
            connectionTimeoutMillis: 15_000,
            application_name: 'zimple-backend',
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
