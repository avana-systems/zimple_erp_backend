import { Column, DataType, Default } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { DocumentStatus } from '../../../common/utils/document-status.util';
import { IPurchaseHeader, IPurchaseLine, IPurchaseLotLine } from './purchase-document.interface';

/**
 * Columns shared by the four purchase register headers. Each register's model extends this and adds
 * its own <reg>_code, purchase_<doc>_no / _date and link columns.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class PurchaseHeaderBaseModel<TAttributes extends IPurchaseHeader = any, TCreation extends {} = any>
  extends BusinessBaseModel<TAttributes, TCreation>
  implements IPurchaseHeader
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare financial_year: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare account_master_id: string;

  @Column(DataType.CHAR(15))
  declare supplier_gstin: string | null;

  @Column(DataType.CHAR(2))
  declare place_of_supply: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_inter_state: boolean;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare bill_total: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare taxable_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare cgst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare sgst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare igst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare cess_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare other_charges: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare other_discounts: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare freight: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare round_off: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare net_amount: string;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare stock_posted: boolean;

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

/** Columns shared by the four purchase register detail tables. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class PurchaseLineBaseModel<TAttributes extends IPurchaseLine = any, TCreation extends {} = any>
  extends BusinessLineModel<TAttributes, TCreation>
  implements IPurchaseLine
{
  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare line_no: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column(DataType.STRING(64))
  declare item_barcode: string | null;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare item_child_qty: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare item_child_free_qty: string;

  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false })
  declare item_child_purchase_rate: string;

  @Column(DataType.DECIMAL(18, 2))
  declare item_child_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_child_sales_rate: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(7, 4), allowNull: false })
  declare discount_pct: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare discount_amount: string;

  @Column(DataType.UUID)
  declare item_tax_master_id: string | null;

  @Default('0')
  @Column({ type: DataType.DECIMAL(7, 4), allowNull: false })
  declare gst_rate: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(7, 4), allowNull: false })
  declare cess_rate: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare taxable_value: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare cgst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare sgst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare igst_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare cess_amount: string;

  @Default('0')
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: false })
  declare line_total: string;

  @Column(DataType.STRING(40))
  declare batch_no: string | null;

  @Column(DataType.DATEONLY)
  declare mfg_date: string | null;

  @Column(DataType.DATEONLY)
  declare expiry_date: string | null;
}

/** Detail lines that point at a stock lot (challan, invoice, returns). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class PurchaseLotLineBaseModel<TAttributes extends IPurchaseLotLine = any, TCreation extends {} = any>
  extends PurchaseLineBaseModel<TAttributes, TCreation>
  implements IPurchaseLotLine
{
  @Column(DataType.UUID)
  declare item_child_barcode_id: string | null;

  @Column(DataType.STRING(30))
  declare item_child_barcode: string | null;
}
