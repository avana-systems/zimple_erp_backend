import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { CentralDataPermissionService } from '../../main/central-data-permission/central-data-permission.service';
import { CreateRoleMasterDto } from './role-master.dto';
import { RoleMasterWithPermissions } from './role-master.interface';
import { RoleMasterModel, RolePermissionModel } from './role-master.model';

/** Staff roles per business (SRD §2.0). Assigning roles to employees arrives with employee_master (Phase 2). */
@Injectable()
export class RoleMasterService {
  constructor(
    @InjectModel(RoleMasterModel) private readonly roleModel: typeof RoleMasterModel,
    @InjectModel(RolePermissionModel) private readonly rolePermissionModel: typeof RolePermissionModel,
    private readonly permissions: CentralDataPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string): Promise<RoleMasterWithPermissions[]> {
    const [roles, grants] = await Promise.all([
      this.roleModel.findAll({ where: { business_id: businessId }, order: [['role_master_code', 'ASC']] }),
      this.rolePermissionModel.findAll({ where: { business_id: businessId } }),
    ]);

    return roles.map((role) => ({
      ...role.toJSON(),
      permission_codes: grants.filter((g) => g.role_master_id === role.id).map((g) => g.permission_code),
    }));
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<RoleMasterModel> {
    const role = await this.roleModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!role) throw new NotFoundException({ message: 'Role not found', details: { code: 'ROLE_NOT_FOUND' } });

    return role;
  }

  /** Creates a role with the next role_master_code for the business and its permission grants. */
  async create(auth: BusinessAuthUser, dto: CreateRoleMasterDto): Promise<RoleMasterWithPermissions> {
    if (!(await this.permissions.allExist(dto.permission_codes))) {
      throw new BadRequestException({ message: 'Unknown permission code', details: { code: 'PERMISSION_UNKNOWN' } });
    }

    return this.sequelize.transaction(async (transaction) => {
      const role = await this.roleModel.create(
        {
          business_id: auth.businessId,
          role_master_code: await nextBusinessCode(
            this.sequelize, transaction, 'mastercreations.role_master', 'role_master_code', auth.businessId,
          ),
          role_name: dto.role_name,
          max_line_discount_pct: dto.max_line_discount_pct ?? null,
          max_bill_discount_pct: dto.max_bill_discount_pct ?? null,
          max_refund_amount: dto.max_refund_amount ?? null,
          max_cash_payout: dto.max_cash_payout ?? null,
          can_override_price: dto.can_override_price ?? false,
          created_by: auth.actorId,
        },
        { transaction },
      );

      await this.rolePermissionModel.bulkCreate(
        dto.permission_codes.map((code) => ({ business_id: auth.businessId, role_master_id: role.id, permission_code: code })),
        { transaction },
      );

      return { ...role.toJSON(), permission_codes: dto.permission_codes };
    });
  }
}
