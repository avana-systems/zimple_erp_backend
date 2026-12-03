import { Column, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IRoleMaster, IRoleMasterCreation, IRolePermission } from './role-master.interface';

/** mastercreations.role_master — a named staff role with POS limits. PK (business_id, id). */
@Table({ schema: 'mastercreations', tableName: 'role_master', version: true })
export class RoleMasterModel extends BusinessBaseModel<IRoleMaster, IRoleMasterCreation> implements IRoleMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare role_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare role_name: string;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_system: boolean;

  @Column(DataType.DECIMAL(7, 4))
  declare max_line_discount_pct: string | null;

  @Column(DataType.DECIMAL(7, 4))
  declare max_bill_discount_pct: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare max_refund_amount: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare max_cash_payout: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare can_override_price: boolean;

  declare version: number;
}

/** mastercreations.role_permission — which permissions a role has. */
@Table({ schema: 'mastercreations', tableName: 'role_permission', timestamps: false })
export class RolePermissionModel extends Model<IRolePermission> implements IRolePermission {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare role_master_id: string;

  @PrimaryKey
  @Column(DataType.TEXT)
  declare permission_code: string;
}
