import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import { IEmployeeSession, IEmployeeSessionCreation } from './employee-session.interface';

/** mastercreations.employee_session — one signed-in device of an employee; always bound to its business. */
@Table({ schema: 'mastercreations', tableName: 'employee_session' })
export class EmployeeSessionModel extends BaseModel<IEmployeeSession, IEmployeeSessionCreation> implements IEmployeeSession {
  protected static protectedAttributes = ['refresh_token_hash'];

  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare employee_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare refresh_token_hash: string;

  @Column(DataType.TEXT)
  declare device_label: string | null;

  @Column(DataType.TEXT)
  declare user_agent: string | null;

  @Column(DataType.STRING(45))
  declare ip_address: string | null;

  @Default(DataType.NOW)
  @Column({ type: DataType.DATE, allowNull: false })
  declare last_used_at: Date;

  @Column({ type: DataType.DATE, allowNull: false })
  declare expires_at: Date;

  @Column(DataType.DATE)
  declare revoked_at: Date | null;

  @Column(DataType.TEXT)
  declare revoke_reason: string | null;
}
