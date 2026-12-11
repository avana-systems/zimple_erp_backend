import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  CustomerNotificationStatus,
  CustomerNotificationType,
  ICustomerNotificationLog,
  ICustomerNotificationLogCreation,
} from './customer-notification.interface';

/** customermgmt.customer_notification_log — every WhatsApp message sent to a customer (scheduled or manual). */
@Table({ schema: 'customermgmt', tableName: 'customer_notification_log' })
export class CustomerNotificationLogModel
  extends BusinessBaseModel<ICustomerNotificationLog, ICustomerNotificationLogCreation>
  implements ICustomerNotificationLog
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare customer_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare notification_type: CustomerNotificationType;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare period_key: string;

  @Default('whatsapp')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare channel: 'whatsapp';

  @Column({ type: DataType.STRING(16), allowNull: false })
  declare destination: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare message: string;

  @Default('pending')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: CustomerNotificationStatus;

  @Column(DataType.TEXT)
  declare provider: string | null;

  @Column(DataType.TEXT)
  declare provider_message_id: string | null;

  @Column(DataType.TEXT)
  declare error: string | null;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare attempts: number;

  @Column(DataType.DATE)
  declare sent_at: Date | null;
}
