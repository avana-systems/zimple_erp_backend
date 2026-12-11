import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IPurchaseBillPending, IPurchaseBillPendingCreation } from './purchase-bill-pending.interface';

/** purchasemgmt.purchase_bill_pending — held purchase bills, keyed by a client-generated pending_bill_ref. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_bill_pending' })
export class PurchaseBillPendingModel extends BusinessBaseModel<IPurchaseBillPending, IPurchaseBillPendingCreation> implements IPurchaseBillPending {
  @Column({ type: DataType.UUID, allowNull: false })
  declare pending_bill_ref: string;

  @Column(DataType.TEXT)
  declare pending_bill_name: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column(DataType.UUID)
  declare account_master_id: string | null;

  @Column(DataType.STRING(30))
  declare purchase_invoice_no: string | null;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 0 })
  declare line_count: number;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false, defaultValue: '0' })
  declare total_qty: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false, defaultValue: '0' })
  declare approx_total: string;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;
}
