import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction } from 'sequelize';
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
import {
  CreateEmployeeMasterDto,
  EmployeeQueryDto,
  ExitEmployeeDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeMasterDto,
  UsernameCheckDto,
} from './employee-master.dto';
import { EmployeeDirectoryView, EmployeeStatus, EmployeeView, SECRET_FIELDS, SENSITIVE_FIELDS } from './employee-master.interface';
import { EmployeeMasterModel } from './employee-master.model';

/** Bank & Payroll is optional on the form for now, but payroll needs all four: the gap is reported, not blocked. */
const BANK_DETAIL_FIELDS = ['bank_name', 'bank_acc_name', 'bank_acc_num', 'bank_ifsc_code'] as const;
/** SQL for "bank details complete" on employee_master (the account number is stored encrypted). */
const BANK_COMPLETE_SQL =
  "(coalesce(trim(bank_name), '') <> '' AND coalesce(trim(bank_acc_name), '') <> '' AND bank_acc_num_enc IS NOT NULL AND coalesce(bank_ifsc_code, '') <> '')";

const PHONE_FIELDS = ['mobile', 'whatsapp', 'spouse_mobile_number', 'father_mobile_number', 'mother_mobile_number'] as const;
const SENSITIVE_PERMISSION = 'mastercreations.employee.sensitive.view';
/** Youngest age at which someone may be employed (Child and Adolescent Labour Act: 14). */
const MIN_EMPLOYEE_AGE = 14;

type EmployeeInput = Partial<CreateEmployeeMasterDto> & { status?: string };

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

  /** Employee Directory ("Filter employees…"): with branch name and "Designation • Branch". */
  async list(auth: BusinessAuthUser, q: EmployeeQueryDto = {}): Promise<EmployeeDirectoryView[]> {
    const where: Record<string | symbol, unknown> = { business_id: auth.businessId };

    if (q.status) where.status = q.status;
    if (q.location_master_id) where.location_master_id = q.location_master_id;
    if (q.bank_details_complete !== undefined) {
      where[Op.and] = [Sequelize.literal(q.bank_details_complete ? BANK_COMPLETE_SQL : `NOT ${BANK_COMPLETE_SQL}`)];
    }

    if (q.search) {
      const like = `%${q.search.trim()}%`;
      const locationIds = await this.sequelize.query<{ id: string }>(
        'SELECT id FROM mastercreations.location_master WHERE business_id = $1 AND location_name ILIKE $2',
        { bind: [auth.businessId, like], type: QueryTypes.SELECT },
      );
      const phone = toE164(q.search);

      where[Op.or] = [
        Sequelize.where(Sequelize.fn('concat_ws', ' ', Sequelize.col('first_name'), Sequelize.col('middle_name'), Sequelize.col('last_name')), { [Op.iLike]: like }),
        { username: { [Op.iLike]: like } },
        { designation: { [Op.iLike]: like } },
        { mobile: { [Op.iLike]: like } },
        ...(phone ? [{ mobile: phone }] : []),
        ...(/^\d+$/.test(q.search.trim()) ? [{ employee_master_code: Number(q.search.trim()) }] : []),
        ...(locationIds.length ? [{ location_master_id: locationIds.map((l) => l.id) }] : []),
      ];
    }

    const employees = await this.employeeModel.findAll({ where, order: [['employee_master_code', 'ASC']] });

    return this.withNames(auth, employees);
  }

  /** "6 active staff": counts by status. */
  async summary(businessId: string) {
    const [row] = await this.sequelize.query<{ total: number; active: number; inactive: number; exited: number; bank_details_pending: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'active')::int AS active,
              count(*) FILTER (WHERE status = 'inactive')::int AS inactive,
              count(*) FILTER (WHERE status = 'exited')::int AS exited,
              count(*) FILTER (WHERE status <> 'exited' AND NOT ${BANK_COMPLETE_SQL})::int AS bank_details_pending
         FROM mastercreations.employee_master WHERE business_id = $1`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );

    return row;
  }

  /** Username field: free or taken (usernames are unique per business, any case), with a free suggestion. */
  async checkUsername(businessId: string, q: UsernameCheckDto) {
    const valid = /^[a-z0-9._-]{3,50}$/.test(q.username);
    const taken = valid ? await this.usernameOwner(businessId, q.username, q.employee_master_id ?? null) : null;

    return {
      username: q.username,
      valid,
      available: valid && !taken,
      suggestion: valid && taken ? await this.suggestUsername(businessId, q.username) : null,
    };
  }

  async getView(auth: BusinessAuthUser, id: string): Promise<EmployeeDirectoryView> {
    const [view] = await this.withNames(auth, [await this.get(auth.businessId, id)]);

    return view;
  }

  /** Adds branch and manager names to views. */
  private async withNames(auth: BusinessAuthUser, employees: EmployeeMasterModel[]): Promise<EmployeeDirectoryView[]> {
    const showSensitive = await this.canSeeSensitive(auth);
    const locationIds = [...new Set(employees.map((e) => e.location_master_id).filter((v): v is string => !!v))];
    const managerIds = [...new Set(employees.map((e) => e.reporting_to_id).filter((v): v is string => !!v))];
    const [locations, managers] = await Promise.all([
      locationIds.length
        ? this.sequelize.query<{ id: string; location_name: string; location_master_code: number }>(
            'SELECT id, location_name, location_master_code FROM mastercreations.location_master WHERE business_id = $1 AND id = ANY($2::uuid[])',
            { bind: [auth.businessId, locationIds], type: QueryTypes.SELECT },
          )
        : [],
      managerIds.length
        ? this.sequelize.query<{ id: string; name: string }>(
            `SELECT id, concat_ws(' ', first_name, last_name) AS name FROM mastercreations.employee_master WHERE business_id = $1 AND id = ANY($2::uuid[])`,
            { bind: [auth.businessId, managerIds], type: QueryTypes.SELECT },
          )
        : [],
    ]);
    const locationById = new Map(locations.map((l) => [l.id, l]));
    const managerById = new Map(managers.map((m) => [m.id, m.name]));

    return employees.map((e) => {
      const location = e.location_master_id ? locationById.get(e.location_master_id) : undefined;

      return {
        ...this.toView(e, showSensitive),
        location_name: location?.location_name ?? null,
        location_master_code: location?.location_master_code ?? null,
        list_subtitle: [e.designation, location?.location_name].filter(Boolean).join(' • '),
        reporting_to_name: e.reporting_to_id ? (managerById.get(e.reporting_to_id) ?? null) : null,
      };
    });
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

    const fullName = [employee.first_name, employee.middle_name, employee.last_name].filter(Boolean).join(' ');
    const initials = [employee.first_name, employee.last_name ?? '']
      .map((n) => n.trim().charAt(0))
      .join('')
      .toUpperCase();

    return {
      ...(view as Omit<EmployeeView, 'sensitive_hidden' | 'full_name' | 'initials' | 'is_whatsapp_same' | 'is_current_address_same'>),
      sensitive_hidden: !showSensitive,
      full_name: fullName,
      initials,
      is_whatsapp_same: !!employee.mobile && employee.mobile === employee.whatsapp,
      is_current_address_same: showSensitive ? !!employee.address && employee.address === employee.current_address : null,
      ...this.bankDetailsStatus(employee),
    };
  }

  /** Which payroll bank fields are still empty (computed before sensitive fields are stripped). */
  bankDetailsStatus(employee: EmployeeMasterModel): { bank_details_complete: boolean; bank_details_missing: string[] } {
    const present: Record<(typeof BANK_DETAIL_FIELDS)[number], boolean> = {
      bank_name: !!employee.bank_name?.trim(),
      bank_acc_name: !!employee.bank_acc_name?.trim(),
      bank_acc_num: !!employee.bank_acc_num_enc,
      bank_ifsc_code: !!employee.bank_ifsc_code,
    };
    const missing = BANK_DETAIL_FIELDS.filter((f) => !present[f]);

    return { bank_details_complete: missing.length === 0, bank_details_missing: missing };
  }

  // ---------- writes ----------

  create(auth: BusinessAuthUser, dto: CreateEmployeeMasterDto): Promise<EmployeeView> {
    const { password, bank_acc_num, role_master_ids, is_whatsapp_same: _w, is_current_address_same: _a, ...fields } = dto;

    return this.sequelize.transaction(async (transaction) => {
      await this.subscriptions.assertWithinLimit(auth.businessId, 'users', 1, transaction);
      if (fields.location_master_id) await this.assertLocationHasRoom(auth.businessId, fields.location_master_id, null, transaction);
      if (fields.reporting_to_id) await this.assertManager(auth.businessId, fields.reporting_to_id, null, transaction);
      await this.assertUsernameFree(auth.businessId, fields.username, transaction);

      const employee = await this.employeeModel.create(
        {
          ...fields,
          ...this.normalisePhones(fields),
          ...(await this.resolveScreenRules(auth.businessId, dto, null, transaction)),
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
    const { bank_acc_num, is_whatsapp_same: _w, is_current_address_same: _a, ...fields } = dto;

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
          ...(await this.resolveScreenRules(auth.businessId, dto, current, transaction)),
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

  /**
   * Screen rules that span fields: date of birth in the past and at least 14 years ago (in the business time zone);
   * WhatsApp "Same as mobile" and "Same as permanent address" copy the source field, and keep following it on
   * later edits while they matched.
   */
  private async resolveScreenRules(
    businessId: string,
    dto: EmployeeInput,
    current: EmployeeMasterModel | null,
    transaction: Transaction,
  ): Promise<{ whatsapp?: string | null; current_address?: string | null }> {
    const out: { whatsapp?: string | null; current_address?: string | null } = {};

    if (dto.date_of_birth) {
      const [{ today }] = await this.sequelize.query<{ today: string }>(
        `SELECT to_char((now() AT TIME ZONE time_zone)::date, 'YYYY-MM-DD') AS today FROM mastercreations.business_master WHERE id = $1`,
        { bind: [businessId], type: QueryTypes.SELECT, transaction },
      );
      const latest = `${Number(today.slice(0, 4)) - MIN_EMPLOYEE_AGE}${today.slice(4)}`;

      if (dto.date_of_birth > today) throw new BadRequestException({ message: 'Date of birth is in the future', details: { code: 'DOB_INVALID', field: 'date_of_birth' } });
      if (dto.date_of_birth > latest) {
        throw new BadRequestException({ message: `Employees must be at least ${MIN_EMPLOYEE_AGE} years old`, details: { code: 'EMPLOYEE_TOO_YOUNG', field: 'date_of_birth' } });
      }
      if (dto.date_of_birth < '1900-01-01') throw new BadRequestException({ message: 'Date of birth is not plausible', details: { code: 'DOB_INVALID', field: 'date_of_birth' } });
    }

    const mobileChanged = dto.mobile !== undefined;
    const mobile = mobileChanged ? this.normalisePhones({ mobile: dto.mobile }).mobile ?? null : (current?.mobile ?? null);
    const whatsappWasSame = !!current?.mobile && current.mobile === current.whatsapp;

    if (dto.is_whatsapp_same ?? (dto.whatsapp === undefined && whatsappWasSame && mobileChanged)) out.whatsapp = mobile;

    const addressChanged = dto.address !== undefined;
    const address = addressChanged ? dto.address! : (current?.address ?? null);
    const addressWasSame = !!current?.address && current.address === current.current_address;

    if (dto.is_current_address_same ?? (dto.current_address === undefined && addressWasSame && addressChanged)) out.current_address = address;
    else if (!current && !dto.current_address) {
      throw new BadRequestException({ message: 'Current address is required unless it is the same as the permanent address', details: { code: 'CURRENT_ADDRESS_REQUIRED', field: 'current_address' } });
    }

    return out;
  }

  /** The employee (other than exceptId) holding this username, any case. */
  private async usernameOwner(businessId: string, username: string, exceptId: string | null, transaction?: Transaction) {
    return this.employeeModel.findOne({
      where: { business_id: businessId, username: username.toLowerCase(), ...(exceptId && { id: { [Op.ne]: exceptId } }) },
      attributes: ['id', 'employee_master_code', 'first_name', 'last_name'],
      transaction,
    });
  }

  private async assertUsernameFree(businessId: string, username: string, transaction: Transaction) {
    const other = await this.usernameOwner(businessId, username, null, transaction);

    if (other) {
      throw new ConflictException({
        message: `Username ${username} is already used by ${[other.first_name, other.last_name].filter(Boolean).join(' ')}`,
        details: { code: 'USERNAME_TAKEN', field: 'username', suggestion: await this.suggestUsername(businessId, username, transaction) },
      });
    }
  }

  /** First free "<username>1", "<username>2", … */
  private async suggestUsername(businessId: string, username: string, transaction?: Transaction): Promise<string | null> {
    const base = username.slice(0, 46);
    const rows = await this.sequelize.query<{ username: string }>(
      `SELECT lower(username) AS username FROM mastercreations.employee_master WHERE business_id = $1 AND lower(username) LIKE $2`,
      { bind: [businessId, `${base}%`], type: QueryTypes.SELECT, transaction },
    );
    const used = new Set(rows.map((r) => r.username));

    for (let n = 1; n < 1000; n++) if (!used.has(`${base}${n}`)) return `${base}${n}`;

    return null;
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
