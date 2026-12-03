import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import { EmployeeAuthUser } from '../../../common/auth/auth-user.interface';
import { RequestMeta } from '../../../common/auth/request-meta';
import { hashPassword, verifyPassword } from '../../../common/utils/password.util';
import { BusinessStatus } from '../business-master/business-master.interface';
import { BusinessMasterModel } from '../business-master/business-master.model';
import { BusinessMasterService } from '../business-master/business-master.service';
import { EmployeeStatus } from '../employee-master/employee-master.interface';
import { EmployeeMasterModel } from '../employee-master/employee-master.model';
import { EmployeeMasterService } from '../employee-master/employee-master.service';
import { EmployeeRoleScopeService } from '../employee-role-scope/employee-role-scope.service';
import { EmployeeSessionService } from '../employee-session/employee-session.service';
import { EmployeeChangePasswordDto, EmployeeLoginDto } from './employee-authentication.dto';
import { EmployeeBusinessSummary, EmployeeLoginResult, EmployeeMeResult } from './employee-authentication.interface';

/** Staff login (client EmployeeMaster username/password), profile and password change. */
@Injectable()
export class EmployeeAuthenticationService {
  constructor(
    private readonly businesses: BusinessMasterService,
    private readonly employees: EmployeeMasterService,
    private readonly roleScopes: EmployeeRoleScopeService,
    private readonly sessions: EmployeeSessionService,
    private readonly sequelize: Sequelize,
  ) {}

  async login(dto: EmployeeLoginDto, meta: RequestMeta): Promise<EmployeeLoginResult> {
    const invalid = new UnauthorizedException({ message: 'Invalid business code, username or password', details: { code: 'INVALID_CREDENTIALS' } });
    const business = await this.businesses.findByCode(dto.business_master_code);
    const employee = business ? await this.employees.findForLogin(business.id, dto.username) : null;

    if (employee && this.employees.isLocked(employee)) {
      throw new HttpException(
        { message: 'Too many failed attempts. Try again later or ask the owner to reset your password.', details: { code: 'ACCOUNT_LOCKED', locked_until: employee.locked_until } },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const passwordOk = await verifyPassword(employee?.password_hash, dto.password);

    if (!business || !employee || !passwordOk) {
      if (employee) await this.employees.registerFailedLogin(employee);
      throw invalid;
    }

    if (employee.status !== EmployeeStatus.Active) {
      throw new UnauthorizedException({ message: 'This staff account is not active', details: { code: 'ACCOUNT_DISABLED' } });
    }
    if ([BusinessStatus.Suspended, BusinessStatus.Closed].includes(business.status)) {
      throw new UnauthorizedException({ message: 'This business is not available', details: { code: 'BUSINESS_UNAVAILABLE' } });
    }

    await this.employees.registerSuccessfulLogin(employee);

    const tokens = await this.sessions.createSession({
      principalId: employee.id,
      businessId: business.id,
      deviceLabel: dto.device_label,
      meta,
    });

    return {
      employee: this.employees.toView(employee, false),
      business: this.summary(business),
      permissions: await this.roleScopes.permissionsFor(business.id, employee.id),
      tokens,
    };
  }

  async me(auth: EmployeeAuthUser): Promise<EmployeeMeResult> {
    const [employee, business] = await Promise.all([
      this.employees.get(auth.businessId, auth.employeeId),
      this.businesses.getById(auth.businessId),
    ]);

    return {
      employee: this.employees.toView(employee, await this.employees.canSeeSensitive(auth)),
      business: this.summary(business),
      permissions: await this.roleScopes.permissionsFor(auth.businessId, auth.employeeId),
    };
  }

  async changePassword(auth: EmployeeAuthUser, dto: EmployeeChangePasswordDto) {
    const employee: EmployeeMasterModel = await this.employees.get(auth.businessId, auth.employeeId);

    if (!(await verifyPassword(employee.password_hash, dto.current_password))) {
      throw new UnauthorizedException({ message: 'Current password is incorrect', details: { code: 'PASSWORD_INCORRECT' } });
    }
    if (dto.current_password === dto.new_password) {
      throw new BadRequestException('New password must be different from the current one');
    }

    let revoked = 0;

    await this.sequelize.transaction(async (transaction) => {
      await employee.update(
        { password_hash: await hashPassword(dto.new_password), password_changed_at: new Date(), updated_by: employee.id },
        { transaction },
      );
      revoked = await this.sessions.revokeAllFor(employee.id, 'password_changed', auth.sessionId, transaction);
    });

    return { message: 'Password changed', sessions_revoked: revoked };
  }

  private summary(business: BusinessMasterModel): EmployeeBusinessSummary {
    return { business_id: business.id, business_master_code: business.business_master_code, business_name: business.business_name };
  }
}
