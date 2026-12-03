import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import { IOwnerSession, IOwnerSessionCreation } from './owner-session.interface';

/** mastercreations.owner_session — one signed-in device of an owner; carries the selected business so refreshes keep it. */
@Table({ schema: 'mastercreations', tableName: 'owner_session' })
export class OwnerSessionModel extends BaseModel<IOwnerSession, IOwnerSessionCreation> implements IOwnerSession {
  protected static protectedAttributes = ['refresh_token_hash'];

  @Column({ type: DataType.UUID, allowNull: false })
  declare owner_id: string;

  @Column(DataType.UUID)
  declare business_id: string | null;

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
