import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { IOwnerMfaRecoveryCode } from './owner-mfa.interface';

/** mastercreations.owner_mfa_recovery_code — single-use 2FA backup codes (HMAC-hashed). */
@Table({ schema: 'mastercreations', tableName: 'owner_mfa_recovery_code', updatedAt: false })
export class OwnerMfaRecoveryCodeModel
  extends Model<IOwnerMfaRecoveryCode, Pick<IOwnerMfaRecoveryCode, 'owner_id' | 'code_hash'>>
  implements IOwnerMfaRecoveryCode
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare owner_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare code_hash: string;

  @Column(DataType.DATE)
  declare consumed_at: Date | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;
}
