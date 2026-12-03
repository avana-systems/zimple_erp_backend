import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ICashDrawerMovement, ICashDrawerMovementCreation, ICashierShift, ICashierShiftCreation, ICashierShiftTender, ICashierShiftTenderCreation } from './cashier-shift.interface';

/** salesmgmt.cashier_shift — a till session on a counter: opening float, cash movements, closing count (SRD 3.21). */
@Table({ schema: 'salesmgmt', tableName: 'cashier_shift', version: true })
export class CashierShiftModel extends BusinessBaseModel<ICashierShift, ICashierShiftCreation> implements ICashierShift {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare cashier_shift_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare counter_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare employee_master_id: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare business_date: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare opened_at: Date;

  @Column({ type: DataType.UUID, allowNull: false })
  declare opened_by: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare opening_float: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare closed_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare closed_by: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare expected_cash: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare counted_cash: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare cash_difference: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare closing_notes: string | null;

  declare version: number;
}

/** salesmgmt.cash_drawer_movement — cash in / out / no-sale drawer opens during a shift. */
@Table({ schema: 'salesmgmt', tableName: 'cash_drawer_movement', updatedAt: false })
export class CashDrawerMovementModel extends Model<ICashDrawerMovement, ICashDrawerMovementCreation> implements ICashDrawerMovement {
  @PrimaryKey
  @Column({ type: DataType.UUID, allowNull: false })
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column({ type: DataType.UUID, allowNull: true })
  declare id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare cashier_shift_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare movement_type: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare amount: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare reason: string | null;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}

/** salesmgmt.cashier_shift_tender — expected vs declared amount per payment mode at shift close (SRD 3.17). */
@Table({ schema: 'salesmgmt', tableName: 'cashier_shift_tender' })
export class CashierShiftTenderModel extends BusinessLineModel<ICashierShiftTender, ICashierShiftTenderCreation> implements ICashierShiftTender {
  @Column({ type: DataType.UUID, allowNull: false })
  declare cashier_shift_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare mode_of_payment_id: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare expected_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare declared_amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare difference_amount: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;
}
