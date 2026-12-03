import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { SequelizeModule } from '@nestjs/sequelize';
import { AuthConfig } from '../../../config/auth.config';
import { EmployeeSessionModel } from './employee-session.model';
import { EmployeeSessionService } from './employee-session.service';

/** Internal: employee session storage. Endpoints live in OwnerSessionController (/auth/refresh, /auth/logout). */
@Module({
  imports: [
    SequelizeModule.forFeature([EmployeeSessionModel]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<AuthConfig>('auth').jwtSecret,
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  providers: [EmployeeSessionService],
  exports: [EmployeeSessionService],
})
export class EmployeeSessionModule {}
