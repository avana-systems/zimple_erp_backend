import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IItemBom, IItemBomCreation, IItemBomDetails, IItemBomDetailsCreation, IProductionVoucher, IProductionVoucherCreation, IProductionVoucherDetails, IProductionVoucherDetailsCreation } from './production-voucher.interface';

/** inventorymgmt.item_bom — bill of materials for producing a finished item. */
@Table({ schema: 'inventorymgmt', tableName: 'item_bom', version: true })
export class ItemBomModel extends BusinessBaseModel<IItemBom, IItemBomCreation> implements IItemBom {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_bom_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare finished_item_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare bom_name: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare output_qty: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  declare version: number;
}

/** inventorymgmt.item_bom_details — components per output_qty of the finished item. */
@Table({ schema: 'inventorymgmt', tableName: 'item_bom_details' })
export class ItemBomDetailsModel extends BusinessLineModel<IItemBomDetails, IItemBomDetailsCreation> implements IItemBomDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_bom_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare component_item_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare component_qty: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare wastage_pct: string;
}

/** inventorymgmt.production_voucher — consumes components and produces a finished lot (SRD 5.24). */
@Table({ schema: 'inventorymgmt', tableName: 'production_voucher', version: true })
export class ProductionVoucherModel extends BusinessBaseModel<IProductionVoucher, IProductionVoucherCreation> implements IProductionVoucher {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare production_voucher_code: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare voucher_no: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare voucher_date: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_bom_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare finished_item_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare produced_qty: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_child_barcode_id: string | null;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare item_child_barcode: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_mrp: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare item_sale_rate: string | null;

  @Column({ type: DataType.STRING(40), allowNull: true })
  declare batch_no: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare mfg_date: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare expiry_date: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare total_component_cost: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare extra_cost: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: true })
  declare unit_cost: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare posted_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare posted_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}

/** inventorymgmt.production_voucher_details — components consumed. */
@Table({ schema: 'inventorymgmt', tableName: 'production_voucher_details' })
export class ProductionVoucherDetailsModel extends BusinessLineModel<IProductionVoucherDetails, IProductionVoucherDetailsCreation> implements IProductionVoucherDetails {
  @Column({ type: DataType.UUID, allowNull: false })
  declare production_voucher_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_child_barcode_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare item_qty: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare consumed_value: string;
}
