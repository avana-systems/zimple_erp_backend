import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ICreditNote, ICreditNoteCreation } from './credit-note.interface';

/** salesmgmt.credit_note — store credit issued to a customer (returns or manual adjustments), redeemable as a payment (SRD 3.22). */
@Table({ schema: 'salesmgmt', tableName: 'credit_note', version: true })
export class CreditNoteModel extends BusinessBaseModel<ICreditNote, ICreditNoteCreation> implements ICreditNote {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare credit_note_code: number;

  @Column({ type: DataType.STRING(30), allowNull: false })
  declare credit_note_no: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare customer_master_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare credit_note_date: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare reason: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare source_doc_type: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare source_doc_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare amount: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare balance: string;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare valid_until: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare cancelled_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare cancelled_by: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare cancel_reason: string | null;

  declare version: number;
}
