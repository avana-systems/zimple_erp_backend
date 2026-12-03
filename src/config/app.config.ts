import { registerAs } from '@nestjs/config';

export interface AppConfig {
  env: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[] | '*';
  swaggerEnabled: boolean;
}

export default registerAs('app', (): AppConfig => {
  const origins = process.env.CORS_ORIGINS ?? '*';

  return {
    env: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '3000', 10),
    apiPrefix: process.env.API_PREFIX ?? 'api/v1',
    corsOrigins: origins === '*' ? '*' : origins.split(',').map((o) => o.trim()),
    swaggerEnabled: (process.env.SWAGGER_ENABLED ?? 'true') === 'true',
  };
});
