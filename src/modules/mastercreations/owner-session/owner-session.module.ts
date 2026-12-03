import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthConfig } from '../../../config/auth.config';
import { EmployeeSessionModule } from '../employee-session/employee-session.module';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OwnerSessionController } from './owner-session.controller';
import { OwnerSessionModel } from './owner-session.model';
import { OwnerSessionService } from './owner-session.service';

@Module({
  imports: [
    SequelizeModule.forFeature([OwnerSessionModel]),
    EmployeeSessionModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<AuthConfig>('auth').jwtSecret,
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [OwnerSessionController],
  providers: [OwnerSessionService, JwtAuthGuard],
  // EmployeeSessionModule is re-exported so the global JwtAuthGuard can resolve EmployeeSessionService.
  exports: [OwnerSessionService, JwtAuthGuard, EmployeeSessionModule],
})
export class OwnerSessionModule {}
