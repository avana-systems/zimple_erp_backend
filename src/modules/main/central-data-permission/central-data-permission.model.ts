import { Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { ICentralDataPermission } from './central-data-permission.interface';

/** main.central_data_permission — platform catalogue of actions. Seeded, read-only. */
@Table({ schema: 'main', tableName: 'central_data_permission', timestamps: false })
export class CentralDataPermissionModel extends Model<ICentralDataPermission> implements ICentralDataPermission {
  @PrimaryKey
  @Column(DataType.TEXT)
  declare permission_code: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare permission_module: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare permission_action: string;

  @Column(DataType.TEXT)
  declare permission_description: string | null;
}
