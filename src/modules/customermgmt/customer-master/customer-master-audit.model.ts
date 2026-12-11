import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { CustomerAuditAction, CustomerAuditChanges, ICustomerMasterAudit, ICustomerMasterAuditCreation } from './customer-master.interface';

/** customermgmt.customer_master_audit — append-only change history of a customer ("View / Audit"). */
@Table({ schema: 'customermgmt', tableName: 'customer_master_audit' })
export class CustomerMasterAuditModel extends BusinessBaseModel<ICustomerMasterAudit, ICustomerMasterAuditCreation> implements ICustomerMasterAudit {
  @Column({ type: DataType.UUID, allowNull: false })
  declare customer_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare action: CustomerAuditAction;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare customer_version: number | null;

  @Column({ type: DataType.JSONB, allowNull: false, defaultValue: {} })
  declare changes: CustomerAuditChanges;
}
