import { BadRequestException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AuthUser, BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { encrypt } from '../../../common/utils/crypto.util';
import { hashPassword } from '../../../common/utils/password.util';
import { toE164 } from '../../../common/utils/phone.util';
import { AuthConfig } from '../../../config/auth.config';
import { BusinessSubscriptionService } from '../business-subscription/business-subscription.service';
import { EmployeeSessionService } from '../employee-session/employee-session.service';
import { GrantEmployeeRoleDto } from '../employee-role-scope/employee-role-scope.dto';
import { EmployeeRoleScopeService } from '../employee-role-scope/employee-role-scope.service';
import { LocationMasterService } from '../location-master/location-master.service';
import { LocationTypeService } from '../location-type/location-type.service';
import { CreateEmployeeMasterDto, ExitEmployeeDto, ResetEmployeePasswordDto, UpdateEmployeeMasterDto } from './employee-master.dto';
import { EmployeeStatus, EmployeeView, SECRET_FIELDS, SENSITIVE_FIELDS } from './employee-master.interface';
import { EmployeeMasterModel } from './employee-master.model';

const PHONE_FIELDS = ['mobile', 'whatsapp', 'spouse_mobile_number', 'father_mobile_number', 'mother_mobile_number'] as const;
const SENSITIVE_PERMISSION = 'mastercreations.employee.sensitive.view';

/** Employee Creation and the employee lifecycle: create, edit, reset password, roles, exit (SRD §3.8). */
@Injectable()
export class EmployeeMasterService implements OnModuleInit {
  private readonly auth: AuthConfig;

  constructor(
    @InjectModel(EmployeeMasterModel) private readonly employeeModel: typeof EmployeeMasterModel,
    private readonly locations: LocationMasterService,
    private readonly locationTypes: LocationTypeService,
    private readonly roleScopes: EmployeeRoleScopeService,
    private readonly sessions: EmployeeSessionService,
    private readonly subscriptions: BusinessSubscriptionService,
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    this.auth = config.getOrThrow<AuthConfig>('auth');
  }

  /** Plan limit `users` counts employees who have not exited. */
  onModuleInit() {
    this.subscriptions.registerUsageCounter('users', (businessId, transaction) =>
      this.employeeModel.count({ where: { business_id: businessId, status: { [Op.ne]: EmployeeStatus.Exited } }, transaction }),
    );
  }

  // ---------- reads ----------

  async list(auth: BusinessAuthUser): Promise<EmployeeView[]> {
    const employees = await this.employeeModel.findAll({
      where: { business_id: auth.businessId },
      order: [['employee_master_code', 'ASC']],
    });
    const showSensitive = await this.canSeeSensitive(auth);

    return employees.map((e) => this.toView(e, showSensitive));
  }

  async getView(auth: BusinessAuthUser, id: string): Promise<EmployeeView> {
    return this.toView(await this.get(auth.businessId, id), await this.canSeeSensitive(auth));
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<EmployeeMasterModel> {
    const employee = await this.employeeModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!employee) throw new NotFoundException({ message: 'Employee not found', details: { code: 'EMPLOYEE_NOT_FOUND' } });

    return employee;
  }

  findForLogin(businessId: string, username: string): Promise<EmployeeMasterModel | null> {
    return this.employeeModel.findOne({ where: { business_id: businessId, username: username.trim().toLowerCase() } });
  }

  countActive(businessId: string): Promise<number> {
    return this.employeeModel.count({ where: { business_id: businessId, status: EmployeeStatus.Active } });
  }

  /** Strips secrets always, and restricted personal data unless allowed. */
  toView(employee: EmployeeMasterModel, showSensitive: boolean): EmployeeView {
    const view = { ...employee.get({ plain: true }) } as Record<string, unknown>;

    for (const field of SECRET_FIELDS) delete view[field];
    if (!showSensitive) for (const field of SENSITIVE_FIELDS) delete view[field];

    return { ...(view as Omit<EmployeeView, 'sensitive_hidden'>), sensitive_hidden: !showSensitive };
  }

  // ---------- writes ----------

  create(auth: BusinessAuthUser, dto: CreateEmployeeMasterDto): Promise<EmployeeView> {
    const { password, bank_acc_num, role_master_ids, ...fields } = dto;

    return this.sequelize.transaction(async (transaction) => {
      await this.subscriptions.assertWithinLimit(auth.businessId, 'users', 1, transaction);
      if (fields.location_master_id) await this.assertLocationHasRoom(auth.businessId, fields.location_master_id, null, transaction);
      if (fields.reporting_to_id) await this.assertManager(auth.businessId, fields.reporting_to_id, null, transaction);

      const employee = await this.employeeModel.create(
        {
          ...fields,
          ...this.normalisePhones(fields),
          ...(bank_acc_num && this.bankAccount(bank_acc_num)),
          business_id: auth.businessId,
          employee_master_code: await nextBusinessCode(
            this.sequelize, transaction, 'mastercreations.employee_master', 'employee_master_code', auth.businessId,
          ),
          password_hash: await hashPassword(password),
          password_changed_at: new Date(),
          created_by: auth.actorId,
        },
        { transaction },
      );

      for (const roleId of role_master_ids ?? []) {
        await this.roleScopes.grant(auth, employee.id, { role_master_id: roleId, reason: 'Assigned at creation' }, transaction);
      }

      return this.toView(employee, await this.canSeeSensitive(auth));
    });
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateEmployeeMasterDto): Promise<EmployeeView> {
    const { bank_acc_num, ...fields } = dto;

    const employee = await this.sequelize.transaction(async (transaction) => {
      const current = await this.getEditable(auth, id, transaction);

      if (fields.location_master_id && fields.location_master_id !== current.location_master_id) {
        await this.assertLocationHasRoom(auth.businessId, fields.location_master_id, current.id, transaction);
      }
      if (fields.reporting_to_id) await this.assertManager(auth.businessId, fields.reporting_to_id, current.id, transaction);

      const { status, ...rest } = fields;

      await current.update(
        {
          ...rest,
          ...(status && { status: status as EmployeeStatus }),
          ...this.normalisePhones(rest),
          ...(bank_acc_num && this.bankAccount(bank_acc_num)),
          updated_by: auth.actorId,
        },
        { transaction },
      );

      // Deactivated staff are signed out immediately.
      if (fields.status === EmployeeStatus.Inactive) {
        await this.sessions.revokeAllFor(current.id, 'employee_deactivated', undefined, transaction);
      }

      return current;
    });

    return this.toView(employee, await this.canSeeSensitive(auth));
  }

  async resetPassword(auth: BusinessAuthUser, id: string, dto: ResetEmployeePasswordDto) {
    if (auth.employeeId === id) {
      throw new ForbiddenException({ message: 'Use change-password for your own account', details: { code: 'SELF_RESET_NOT_ALLOWED' } });
    }

    await this.sequelize.transaction(async (transaction) => {
      const employee = await this.getEditable(auth, id, transaction);

      await employee.update(
        {
          password_hash: await hashPassword(dto.new_password),
          password_changed_at: new Date(),
          failed_login_count: 0,
          locked_until: null,
          updated_by: auth.actorId,
        },
        { transaction },
      );
      await this.sessions.revokeAllFor(employee.id, 'password_reset_by_admin', undefined, transaction);
    });

    return { message: 'Password reset. The employee has been signed out of all devices.' };
  }

  /** Employee exit: access is revoked at once (roles ended, sessions revoked), history is kept (SRD §3.8 B). */
  async exit(auth: BusinessAuthUser, id: string, dto: ExitEmployeeDto) {
    if (auth.employeeId === id) throw new ForbiddenException({ message: 'You cannot exit yourself', details: { code: 'SELF_EXIT_NOT_ALLOWED' } });

    return this.sequelize.transaction(async (transaction) => {
      const employee = await this.getEditable(auth, id, transaction);

      if (employee.joining_date && dto.exit_date < employee.joining_date) {
        throw new BadRequestException({ message: 'exit_date is before joining_date', details: { code: 'DATE_RANGE_INVALID' } });
      }

      await employee.update({ status: EmployeeStatus.Exited, exit_date: dto.exit_date, updated_by: auth.actorId }, { transaction });
      await this.roleScopes.endAll(auth.businessId, employee.id, transaction);
      const revoked = await this.sessions.revokeAllFor(employee.id, 'employee_exited', undefined, transaction);

      return { message: 'Employee exited; access revoked', sessions_revoked: revoked };
    });
  }

  // ---------- roles ----------

  async listRoles(auth: BusinessAuthUser, id: string) {
    await this.get(auth.businessId, id);

    return this.roleScopes.listForEmployee(auth.businessId, id);
  }

  async grantRole(auth: BusinessAuthUser, id: string, dto: GrantEmployeeRoleDto) {
    if (auth.employeeId === id) {
      throw new ForbiddenException({ message: 'You cannot change your own roles', details: { code: 'SELF_GRANT_NOT_ALLOWED' } });
    }

    await this.getEditable(auth, id);

    return this.roleScopes.grant(auth, id, dto);
  }

  async revokeRole(auth: BusinessAuthUser, id: string, scopeId: string) {
    if (auth.employeeId === id) {
      throw new ForbiddenException({ message: 'You cannot change your own roles', details: { code: 'SELF_GRANT_NOT_ALLOWED' } });
    }

    return this.roleScopes.revoke(auth.businessId, id, scopeId);
  }

  // ---------- login support (used by employee-authentication) ----------

  isLocked(employee: EmployeeMasterModel): boolean {
    return !!employee.locked_until && employee.locked_until > new Date();
  }

  async registerFailedLogin(employee: EmployeeMasterModel): Promise<void> {
    const failed = employee.failed_login_count + 1;
    const lock = failed >= this.auth.loginMaxAttempts;

    await employee.update({
      failed_login_count: lock ? 0 : failed,
      locked_until: lock ? new Date(Date.now() + this.auth.lockoutMin * 60_000) : employee.locked_until,
    });
  }

  async registerSuccessfulLogin(employee: EmployeeMasterModel): Promise<void> {
    await employee.update({ failed_login_count: 0, locked_until: null, last_login_at: new Date() });
  }

  async canSeeSensitive(auth: AuthUser): Promise<boolean> {
    if (auth.principal === 'owner') return true;
    if (!auth.businessId || !auth.employeeId) return false;

    return (await this.roleScopes.permissionsFor(auth.businessId, auth.employeeId)).includes(SENSITIVE_PERMISSION);
  }

  // ---------- internals ----------

  private async getEditable(auth: BusinessAuthUser, id: string, transaction?: Transaction): Promise<EmployeeMasterModel> {
    const employee = await this.get(auth.businessId, id, transaction);

    if (employee.status === EmployeeStatus.Exited) {
      throw new BadRequestException({ message: 'Employee has exited', details: { code: 'EMPLOYEE_EXITED' } });
    }

    return employee;
  }

  /** Location must be active, and its type's employee_limit (if any) not yet reached. */
  private async assertLocationHasRoom(businessId: string, locationId: string, exceptEmployeeId: string | null, transaction: Transaction) {
    const location = await this.locations.get(businessId, locationId, transaction);

    if (!location.is_active) throw new BadRequestException({ message: 'Location is inactive', details: { code: 'INACTIVE_REFERENCE' } });

    const type = await this.locationTypes.get(businessId, location.location_type_id, transaction);

    if (type.employee_limit === null) return;

    const staff = await this.employeeModel.count({
      where: {
        business_id: businessId,
        location_master_id: locationId,
        status: { [Op.ne]: EmployeeStatus.Exited },
        ...(exceptEmployeeId && { id: { [Op.ne]: exceptEmployeeId } }),
      },
      transaction,
    });

    if (staff >= type.employee_limit) {
      throw new BadRequestException({
        message: `${location.location_name} already has its ${type.employee_limit} allowed employees`,
        details: { code: 'LOCATION_EMPLOYEE_LIMIT', limit: type.employee_limit },
      });
    }
  }

  private async assertManager(businessId: string, managerId: string, employeeId: string | null, transaction: Transaction) {
    if (managerId === employeeId) {
      throw new BadRequestException({ message: 'An employee cannot report to themselves', details: { code: 'REPORTING_TO_SELF' } });
    }

    const manager = await this.get(businessId, managerId, transaction);

    if (manager.status === EmployeeStatus.Exited) {
      throw new BadRequestException({ message: 'Reporting manager has exited', details: { code: 'EMPLOYEE_EXITED' } });
    }
  }

  private normalisePhones(fields: Partial<Record<(typeof PHONE_FIELDS)[number], string>>) {
    const out: Partial<Record<(typeof PHONE_FIELDS)[number], string | null>> = {};

    for (const key of PHONE_FIELDS) {
      const raw = fields[key];

      if (raw === undefined) continue;
      if (raw === '') {
        out[key] = null;
        continue;
      }

      const e164 = toE164(raw);

      if (!e164) throw new BadRequestException({ message: `Invalid phone number in ${key}`, details: { code: 'PHONE_INVALID', field: key } });

      out[key] = e164;
    }

    return out;
  }

  private bankAccount(accountNumber: string) {
    return { bank_acc_num_enc: encrypt(accountNumber, this.auth.encryptionKey), bank_acc_last4: accountNumber.slice(-4) };
  }
}
