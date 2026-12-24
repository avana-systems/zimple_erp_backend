import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Sequelize } from 'sequelize-typescript';
import { AppModule } from './app.module';
import { finalizeOpenApi } from './common/swagger/openapi-finalize';
import { AppConfig } from './config/app.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const appConfig = app.get(ConfigService).getOrThrow<AppConfig>('app');
  const logger = new Logger('Bootstrap');

  app.setGlobalPrefix(appConfig.apiPrefix);
  app.enableCors({ origin: appConfig.corsOrigins === '*' ? true : appConfig.corsOrigins, credentials: true });
  app.enableShutdownHooks();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (appConfig.swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('Zimple ERP API')
      .setDescription('Zimple ERP backend')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();

    SwaggerModule.setup('docs', app, finalizeOpenApi(SwaggerModule.createDocument(app, config), app.get(Sequelize)));
  }

  await app.listen(appConfig.port);
  logger.log(`Running on http://localhost:${appConfig.port}/${appConfig.apiPrefix} (env: ${appConfig.env})`);
  if (appConfig.swaggerEnabled) logger.log(`Swagger docs at http://localhost:${appConfig.port}/docs`);
}

void bootstrap();
