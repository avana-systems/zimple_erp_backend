import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { DocumentStatus } from '../../../common/utils/document-status.util';
import {
  IPhysicalStockTaking,
  IPhysicalStockTakingCreation,
  IPhysicalStockTakingDetail,
  IPhysicalStockTakingDetailCreation,
} from './physical-stock-taking.interface';

/** inventorymgmt.physical_stock_taking (client PhysicalStockTaking). */
@Table({ schema: 'inventorymgmt', tableName: 'physical_stock_taking', version: true })
export class PhysicalStockTakingModel extends BusinessBaseModel<IPhysicalStockTaking, IPhysicalStockTakingCreation> implements IPhysicalStockTaking {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare physical_stock_taking_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare count_date: string;

  @Column(DataType.TEXT)
  declare remarks: string | null;

  @Default(DocumentStatus.Draft)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: DocumentStatus;

  @Column(DataType.DATE)
  declare posted_at: Date | null;

  @Column(DataType.UUID)
  declare posted_by: string | null;

  @Column(DataType.DATE)
  declare cancelled_at: Date | null;

  @Column(DataType.UUID)
  declare cancelled_by: string | null;

  @Column(DataType.TEXT)
  declare cancel_reason: string | null;

  declare version: number;
}

/** inventorymgmt.physical_stock_taking_details (client PhysicalStockTakingDetails). */
@Table({ schema: 'inventorymgmt', tableName: 'physical_stock_taking_details' })
export class PhysicalStockTakingDetailModel
  extends BusinessLineModel<IPhysicalStockTakingDetail, IPhysicalStockTakingDetailCreation>
  implements IPhysicalStockTakingDetail
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare physical_stock_taking_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_child_barcode_id: string;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare item_child_barcode: string;

  @Column(DataType.DECIMAL(18, 3))
  declare system_qty: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare item_child_qty: string;

  @Column(DataType.DECIMAL(18, 3))
  declare variance_qty: string | null;

  @Column(DataType.DECIMAL(18, 4))
  declare item_child_purchase_rate: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_child_mrp: string | null;
}
