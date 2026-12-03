import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IDayEndClosing, IDayEndClosingCreation } from './day-end-closing.interface';

/** salesmgmt.day_end_closing — closes a business date at a location; no more bills or returns for it (SRD 3.18). */
@Table({ schema: 'salesmgmt', tableName: 'day_end_closing', version: true })
export class DayEndClosingModel extends BusinessBaseModel<IDayEndClosing, IDayEndClosingCreation> implements IDayEndClosing {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare day_end_closing_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare business_date: string;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare bills_count: number;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare returns_count: number;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare voids_count: number;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare gross_sales: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare returns_total: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare net_sales: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare taxable_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare tax_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cash_expected: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cash_counted: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cash_difference: string | null;

  @Column({ type: DataType.JSONB, allowNull: true })
  declare tender_summary: Record<string, unknown> | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare closed_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare closed_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare reopened_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare reopened_by: string | null;

  declare version: number;
}
