import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  ISalesCoupon,
  ISalesCouponCreation,
  ISalesScheme,
  ISalesSchemeCreation,
  ISalesSchemeTarget,
  ISalesSchemeTargetCreation,
} from './sales-scheme.interface';

/** salesmgmt.sales_scheme — automatic POS promotion (multi-buy, buy X get Y, item discount, bill discount). */
@Table({ schema: 'salesmgmt', tableName: 'sales_scheme', version: true })
export class SalesSchemeModel extends BusinessBaseModel<ISalesScheme, ISalesSchemeCreation> implements ISalesScheme {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sales_scheme_code: number;
  @Column({ type: DataType.TEXT, allowNull: false }) declare scheme_name: string;
  @Column({ type: DataType.STRING(60), allowNull: true }) declare scheme_label: string | null;
  @Column({ type: DataType.STRING(20), allowNull: false }) declare scheme_type: string;
  @Column({ type: DataType.STRING(20), allowNull: false }) declare benefit_type: string;
  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false }) declare benefit_value: string;
  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true }) declare buy_qty: string | null;
  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true }) declare get_qty: string | null;
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true }) declare max_discount: string | null;
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true }) declare min_bill_amount: string | null;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare valid_from: string;
  @Column({ type: DataType.DATEONLY, allowNull: true }) declare valid_to: string | null;
  @Column({ type: DataType.ARRAY(DataType.SMALLINT), allowNull: true }) declare days_of_week: number[] | null;
  @Column({ type: DataType.TIME, allowNull: true }) declare time_from: string | null;
  @Column({ type: DataType.TIME, allowNull: true }) declare time_to: string | null;
  @Column({ type: DataType.UUID, allowNull: true }) declare location_master_id: string | null;
  @Column({ type: DataType.STRING(30), allowNull: true }) declare customer_tier: string | null;
  @Default(0) @Column({ type: DataType.INTEGER, allowNull: false }) declare priority: number;
  @Default(true) @Column({ type: DataType.BOOLEAN, allowNull: false }) declare is_active: boolean;
  @Column(DataType.TEXT) declare about: string | null;
  declare version: number;
}

/** salesmgmt.sales_scheme_target — what a scheme covers (none = every item). */
@Table({ schema: 'salesmgmt', tableName: 'sales_scheme_target', timestamps: false })
export class SalesSchemeTargetModel extends Model<ISalesSchemeTarget, ISalesSchemeTargetCreation> implements ISalesSchemeTarget {
  @PrimaryKey @Column(DataType.UUID) declare business_id: string;
  @PrimaryKey @Default(DataType.UUIDV4) @Column(DataType.UUID) declare id: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare sales_scheme_id: string;
  @Column({ type: DataType.STRING(20), allowNull: false }) declare target_type: string;
  @Column({ type: DataType.UUID, allowNull: false }) declare target_id: string;
  @Default('buy') @Column({ type: DataType.STRING(5), allowNull: false }) declare applies_to: string;
  @CreatedAt @Column({ type: DataType.DATE, field: 'created_at' }) declare created_at: Date;
}

/** salesmgmt.sales_coupon — coupon codes; uses are counted from posted bills. */
@Table({ schema: 'salesmgmt', tableName: 'sales_coupon', version: true })
export class SalesCouponModel extends BusinessBaseModel<ISalesCoupon, ISalesCouponCreation> implements ISalesCoupon {
  @Column({ type: DataType.INTEGER, allowNull: false }) declare sales_coupon_code: number;
  @Column({ type: DataType.STRING(30), allowNull: false }) declare coupon_code: string;
  @Column({ type: DataType.TEXT, allowNull: true }) declare coupon_name: string | null;
  @Column({ type: DataType.STRING(10), allowNull: false }) declare discount_type: string;
  @Column({ type: DataType.DECIMAL(18, 4), allowNull: false }) declare discount_value: string;
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true }) declare max_discount: string | null;
  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true }) declare min_bill_amount: string | null;
  @Column({ type: DataType.DATEONLY, allowNull: false }) declare valid_from: string;
  @Column({ type: DataType.DATEONLY, allowNull: true }) declare valid_to: string | null;
  @Column({ type: DataType.INTEGER, allowNull: true }) declare usage_limit: number | null;
  @Column({ type: DataType.INTEGER, allowNull: true }) declare per_customer_limit: number | null;
  @Default(false) @Column({ type: DataType.BOOLEAN, allowNull: false }) declare requires_customer: boolean;
  @Column({ type: DataType.UUID, allowNull: true }) declare location_master_id: string | null;
  @Default(true) @Column({ type: DataType.BOOLEAN, allowNull: false }) declare is_active: boolean;
  declare version: number;
}
