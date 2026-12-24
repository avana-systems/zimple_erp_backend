import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IModeOfPayment, IModeOfPaymentCreation } from './mode-of-payment.interface';

/** accounts.mode_of_payment — payment modes of a business, copied from central data (client ModeOfPayment). */
@Table({ schema: 'accounts', tableName: 'mode_of_payment', version: true })
export class ModeOfPaymentModel extends BusinessBaseModel<IModeOfPayment, IModeOfPaymentCreation> implements IModeOfPayment {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare mop_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare mop_name: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare mop_type: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_account_id: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare mop_commission_rate: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare mop_upi_vpa: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare mop_upi_payee_name: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare mop_commission_ledger_id: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare mop_bank_name: string | null;

  @Column({ type: DataType.STRING(120), allowNull: true })
  declare mop_bank_account_name: string | null;

  @Column({ type: DataType.STRING(34), allowNull: true })
  declare mop_bank_account_no: string | null;

  @Column({ type: DataType.STRING(11), allowNull: true })
  declare mop_bank_ifsc: string | null;

  @Column({ type: DataType.STRING(100), allowNull: true })
  declare mop_bank_branch: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare mop_print_on_documents: boolean;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
