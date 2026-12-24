import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ISalesSetting, ISalesSettingCreation } from './sales-setting.interface';

/** salesmgmt.sales_setting — one row per business: POS pricing, discount limits, rounding, numbering. */
@Table({ schema: 'salesmgmt', tableName: 'sales_setting', version: true })
export class SalesSettingModel extends BusinessBaseModel<ISalesSetting, ISalesSettingCreation> implements ISalesSetting {
  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare price_includes_tax: boolean;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare max_line_discount_pct: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare max_bill_discount_pct: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare round_off_to: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare allow_credit_sales: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare require_open_shift: boolean;

  @Column({ type: DataType.STRING(10), allowNull: true })
  declare bill_number_prefix: string;

  @Column({ type: DataType.STRING(10), allowNull: true })
  declare return_number_prefix: string;

  @Column({ type: DataType.STRING(10), allowNull: true })
  declare credit_note_prefix: string;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare credit_note_validity_days: number;

  @Column({ type: DataType.INTEGER, allowNull: false, defaultValue: 14 })
  declare quotation_validity_days: number;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare quotation_terms: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare allow_sale_above_mrp: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare scale_barcode_enabled: boolean;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare scale_barcode_prefixes: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare scale_plu_length: number;

  @Column({ type: DataType.STRING(10), allowNull: false })
  declare scale_value_type: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare scale_value_decimals: number;

  declare version: number;
}
