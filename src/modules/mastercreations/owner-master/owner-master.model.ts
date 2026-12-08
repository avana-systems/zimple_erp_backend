import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BaseModel } from '../../../common/models/base.model';
import { IOwnerMaster, IOwnerMasterCreation, OwnerStatus } from './owner-master.interface';

/** mastercreations.owner_master — a business owner and their login (client OwnerMaster). */
@Table({ schema: 'mastercreations', tableName: 'owner_master' })
export class OwnerMasterModel extends BaseModel<IOwnerMaster, IOwnerMasterCreation> implements IOwnerMaster {
  protected static protectedAttributes = [
    'password_hash',
    'mfa_secret_enc',
    'failed_login_count',
    'locked_until',
    'business_registration_draft',
  ];

  @Column({ type: DataType.TEXT, allowNull: false })
  declare first_name: string;

  @Column(DataType.TEXT)
  declare last_name: string | null;

  @Column(DataType.CITEXT)
  declare username: string | null;

  @Column(DataType.CITEXT)
  declare email: string | null;

  @Column(DataType.STRING(15))
  declare mobile: string | null;

  @Column(DataType.STRING(15))
  declare whatsapp: string | null;

  /** "WhatsApp number is same as mobile": whatsapp then mirrors mobile. */
  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_whatsapp_same: boolean;

  @Column(DataType.TEXT)
  declare password_hash: string | null;

  @Column(DataType.BLOB)
  declare mfa_secret_enc: Buffer | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare mfa_enabled: boolean;

  @Default(OwnerStatus.PendingVerification)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: OwnerStatus;

  @Column(DataType.TEXT)
  declare address1: string | null;

  @Column(DataType.TEXT)
  declare address2: string | null;

  @Column(DataType.TEXT)
  declare city: string | null;

  @Column(DataType.STRING(6))
  declare pin: string | null;

  @Column(DataType.TEXT)
  declare district: string | null;

  @Column(DataType.TEXT)
  declare state: string | null;

  @Default('India')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare country: string;

  @Column(DataType.DATE)
  declare email_verified_at: Date | null;

  @Column(DataType.DATE)
  declare mobile_verified_at: Date | null;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare failed_login_count: number;

  @Column(DataType.DATE)
  declare locked_until: Date | null;

  @Column(DataType.DATE)
  declare password_changed_at: Date | null;

  @Column(DataType.DATE)
  declare last_login_at: Date | null;

  @Column(DataType.DATE)
  declare terms_accepted_at: Date | null;

  @Column(DataType.JSONB)
  declare business_registration_draft: Record<string, unknown> | null;
}
