import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { Principal } from '../../../common/auth/auth-user.interface';
import { BaseSessionService } from '../../../common/auth/base-session.service';
import { AuthConfig } from '../../../config/auth.config';
import { EmployeeSessionModel } from './employee-session.model';

/** Employee sessions (mastercreations.employee_session). Refresh tokens start with "e." */
@Injectable()
export class EmployeeSessionService extends BaseSessionService {
  protected readonly principal: Principal = 'employee';
  protected readonly principalColumn = 'employee_master_id';
  readonly refreshPrefix = 'e.';

  constructor(
    @InjectModel(EmployeeSessionModel) sessionModel: typeof EmployeeSessionModel,
    jwt: JwtService,
    config: ConfigService,
  ) {
    super(sessionModel, jwt, config.getOrThrow<AuthConfig>('auth'));
  }
}
