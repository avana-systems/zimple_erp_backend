import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { IOwnerVerificationCode, IOwnerVerificationCodeCreation, OtpChannel, OtpPurpose } from './owner-verification-code.interface';

/** mastercreations.owner_verification_code — one-time codes; only an HMAC of the code is stored. */
@Table({ schema: 'mastercreations', tableName: 'owner_verification_code', updatedAt: false })
export class OwnerVerificationCodeModel
  extends Model<IOwnerVerificationCode, IOwnerVerificationCodeCreation>
  implements IOwnerVerificationCode
{
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column(DataType.UUID)
  declare owner_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare purpose: OtpPurpose;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare channel: OtpChannel;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare target: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare code_hash: string;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare attempts: number;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare max_attempts: number;

  @Column({ type: DataType.DATE, allowNull: false })
  declare expires_at: Date;

  @Column(DataType.DATE)
  declare consumed_at: Date | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;
}
