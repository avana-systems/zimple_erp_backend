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
          dialectOptions: db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : {},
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
