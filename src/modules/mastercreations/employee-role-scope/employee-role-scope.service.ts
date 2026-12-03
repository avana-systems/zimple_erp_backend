import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { LocationMasterService } from '../location-master/location-master.service';
import { RoleMasterService } from '../role-master/role-master.service';
import { GrantEmployeeRoleDto } from './employee-role-scope.dto';
import { EmployeeRoleGrant } from './employee-role-scope.interface';
import { EmployeeRoleScopeModel } from './employee-role-scope.model';

const ACTIVE_NOW = 'ers.valid_from <= now() AND (ers.valid_to IS NULL OR ers.valid_to > now())';

/** Role grants of employees and the permission set they add up to (SRD §2.0: roles per branch, temporary elevation). */
@Injectable()
export class EmployeeRoleScopeService {
  constructor(
    @InjectModel(EmployeeRoleScopeModel) private readonly scopeModel: typeof EmployeeRoleScopeModel,
    private readonly roles: RoleMasterService,
    private readonly locations: LocationMasterService,
    private readonly sequelize: Sequelize,
  ) {}

  /** Union of permission codes from the employee's current grants (any location). */
  async permissionsFor(businessId: string, employeeId: string): Promise<string[]> {
    const rows = await this.sequelize.query<{ permission_code: string }>(
      `SELECT DISTINCT rp.permission_code
         FROM mastercreations.employee_role_scope ers
         JOIN mastercreations.role_permission rp
           ON rp.business_id = ers.business_id AND rp.role_master_id = ers.role_master_id
        WHERE ers.business_id = $1 AND ers.employee_master_id = $2 AND ${ACTIVE_NOW}
        ORDER BY 1`,
      { bind: [businessId, employeeId], type: QueryTypes.SELECT },
    );

    return rows.map((r) => r.permission_code);
  }

  listForEmployee(businessId: string, employeeId: string): Promise<EmployeeRoleGrant[]> {
    return this.sequelize.query<EmployeeRoleGrant>(
      `SELECT ers.*, rm.role_name, rm.role_master_code, lm.location_name, (${ACTIVE_NOW}) AS is_current
         FROM mastercreations.employee_role_scope ers
         JOIN mastercreations.role_master rm ON rm.business_id = ers.business_id AND rm.id = ers.role_master_id
         LEFT JOIN mastercreations.location_master lm ON lm.business_id = ers.business_id AND lm.id = ers.location_master_id
        WHERE ers.business_id = $1 AND ers.employee_master_id = $2
        ORDER BY ers.created_at`,
      { bind: [businessId, employeeId], type: QueryTypes.SELECT },
    );
  }

  /** The caller has already checked that the employee exists and has not exited. */
  async grant(auth: BusinessAuthUser, employeeId: string, dto: GrantEmployeeRoleDto, transaction?: Transaction) {
    await this.roles.get(auth.businessId, dto.role_master_id, transaction);

    if (dto.location_master_id) await this.locations.get(auth.businessId, dto.location_master_id, transaction);
    if (dto.valid_to && new Date(dto.valid_to) <= new Date()) {
      throw new BadRequestException({ message: 'valid_to must be in the future', details: { code: 'DATE_RANGE_INVALID' } });
    }

    return this.scopeModel.create(
      {
        business_id: auth.businessId,
        employee_master_id: employeeId,
        role_master_id: dto.role_master_id,
        location_master_id: dto.location_master_id ?? null,
        valid_to: dto.valid_to ? new Date(dto.valid_to) : null,
        granted_by: auth.actorId,
        reason: dto.reason ?? null,
      },
      { transaction },
    );
  }

  async revoke(businessId: string, employeeId: string, scopeId: string) {
    const deleted = await this.scopeModel.destroy({
      where: { business_id: businessId, employee_master_id: employeeId, id: scopeId },
    });

    if (!deleted) throw new NotFoundException({ message: 'Role grant not found', details: { code: 'ROLE_GRANT_NOT_FOUND' } });

    return { message: 'Role removed' };
  }

  /** Ends every current grant (employee exit). History rows are kept. */
  async endAll(businessId: string, employeeId: string, transaction?: Transaction): Promise<void> {
    await this.sequelize.query(
      `UPDATE mastercreations.employee_role_scope ers SET valid_to = now()
        WHERE ers.business_id = $1 AND ers.employee_master_id = $2 AND (ers.valid_to IS NULL OR ers.valid_to > now())`,
      { bind: [businessId, employeeId], transaction },
    );
  }
}
