import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table, UpdatedAt } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  FinancialPeriodStatus,
  FinancialYearStatus,
  IFinancialPeriod,
  IFinancialPeriodCreation,
  IFinancialYear,
  IFinancialYearCreation,
} from './financial-year.interface';

/** accounts.financial_year — financial year per legal entity (Apr–Mar by default). */
@Table({ schema: 'accounts', tableName: 'financial_year', version: true })
export class FinancialYearModel extends BusinessBaseModel<IFinancialYear, IFinancialYearCreation> implements IFinancialYear {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare financial_year_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare legal_entity_master_id: string;

  @Column({ type: DataType.STRING(9), allowNull: false })
  declare fy_label: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare start_date: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare end_date: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare books_begin_date: string;

  @Default(FinancialYearStatus.Open)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: FinancialYearStatus;

  declare version: number;
}

/** accounts.financial_period — a month of a financial year; open, soft-closed or locked. */
@Table({ schema: 'accounts', tableName: 'financial_period' })
export class FinancialPeriodModel extends Model<IFinancialPeriod, IFinancialPeriodCreation> implements IFinancialPeriod {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare financial_year_id: string;

  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare period_no: number;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare start_date: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare end_date: string;

  @Default(FinancialPeriodStatus.Open)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: FinancialPeriodStatus;

  @Column(DataType.UUID)
  declare locked_by: string | null;

  @Column(DataType.DATE)
  declare locked_at: Date | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;
}
