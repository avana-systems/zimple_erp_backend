import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { IEmployeeRoleScope, IEmployeeRoleScopeCreation } from './employee-role-scope.interface';

/** mastercreations.employee_role_scope — role granted to an employee at a location (NULL = all), optionally time-boxed. */
@Table({ schema: 'mastercreations', tableName: 'employee_role_scope', updatedAt: false })
export class EmployeeRoleScopeModel
  extends Model<IEmployeeRoleScope, IEmployeeRoleScopeCreation>
  implements IEmployeeRoleScope
{
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare employee_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare role_master_id: string;

  @Column(DataType.UUID)
  declare location_master_id: string | null;

  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, allowNull: false })
  declare valid_from: Date;

  @Column(DataType.DATE)
  declare valid_to: Date | null;

  @Column(DataType.UUID)
  declare granted_by: string | null;

  @Column(DataType.TEXT)
  declare reason: string | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;
}
