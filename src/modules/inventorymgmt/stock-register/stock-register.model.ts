import { Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';

import { IItemChildBarcode, IStockLedger, IStockRegister, StockMovementType, StockSourceDocType } from './stock-register.interface';

/** inventorymgmt.item_child_barcode — lots are created by StockPostingService only. */
@Table({ schema: 'inventorymgmt', tableName: 'item_child_barcode', updatedAt: false })
export class ItemChildBarcodeModel extends Model<IItemChildBarcode> implements IItemChildBarcode {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare id: string;

  @Column(DataType.STRING(30))
  declare item_child_barcode: string;

  @Column(DataType.UUID)
  declare item_master_id: string;

  @Column(DataType.DECIMAL(18, 4))
  declare item_child_purchase_rate: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_child_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_child_sales_rate: string | null;

  @Column(DataType.STRING(40))
  declare batch_no: string | null;

  @Column(DataType.DATEONLY)
  declare mfg_date: string | null;

  @Column(DataType.DATEONLY)
  declare expiry_date: string | null;

  @Column(DataType.UUID)
  declare accounts_master_id: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
  declare is_consignment: boolean;

  @Column(DataType.TEXT)
  declare source_doc_type: string;

  @Column(DataType.UUID)
  declare source_doc_id: string | null;

  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column(DataType.UUID)
  declare created_by: string | null;
}

/** inventorymgmt.stock_register — written by StockPostingService only. */
@Table({ schema: 'inventorymgmt', tableName: 'stock_register' })
export class StockRegisterModel extends Model<IStockRegister> implements IStockRegister {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare id: string;

  @Column(DataType.UUID)
  declare location_master_id: string;

  @Column(DataType.UUID)
  declare item_master_id: string;

  @Column(DataType.UUID)
  declare item_child_barcode_id: string;

  @Column(DataType.DECIMAL(18, 3))
  declare item_qty: string;

  @Column(DataType.DECIMAL(18, 4))
  declare item_pur_rate: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_sale_rate: string | null;

  @Column(DataType.DATE)
  declare last_movement_at: Date | null;

  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;
}

/** inventorymgmt.stock_ledger — append-only; corrections are reversal rows. */
@Table({ schema: 'inventorymgmt', tableName: 'stock_ledger', timestamps: false })
export class StockLedgerModel extends Model<IStockLedger> implements IStockLedger {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare id: string;

  @Column(DataType.DATE)
  declare posted_at: Date;

  @Column(DataType.DATEONLY)
  declare movement_date: string;

  @Column(DataType.UUID)
  declare location_master_id: string;

  @Column(DataType.UUID)
  declare item_master_id: string;

  @Column(DataType.UUID)
  declare item_child_barcode_id: string;

  @Column(DataType.DECIMAL(18, 3))
  declare qty: string;

  @Column(DataType.DECIMAL(18, 4))
  declare unit_cost: string;

  @Column(DataType.DECIMAL(18, 2))
  declare value: string;

  @Column(DataType.DECIMAL(18, 3))
  declare balance_qty: string;

  @Column(DataType.TEXT)
  declare movement_type: StockMovementType;

  @Column(DataType.TEXT)
  declare source_doc_type: StockSourceDocType;

  @Column(DataType.UUID)
  declare source_doc_id: string;

  @Column(DataType.UUID)
  declare source_line_id: string | null;

  @Column(DataType.UUID)
  declare reverses_id: string | null;

  @Column(DataType.UUID)
  declare created_by: string | null;
}

