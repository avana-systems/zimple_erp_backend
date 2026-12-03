import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISupplierStatementReconciliation, ISupplierStatementReconciliationCreation, ISupplierStatementReconciliationLine, ISupplierStatementReconciliationLineCreation } from './supplier-statement.interface';

/** purchasemgmt.supplier_statement_reconciliation — our supplier ledger matched against the supplier's statement (SRD 4.17). */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_statement_reconciliation', version: true })
export class SupplierStatementReconciliationModel extends BusinessBaseModel<ISupplierStatementReconciliation, ISupplierStatementReconciliationCreation> implements ISupplierStatementReconciliation {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare supplier_statement_reconciliation_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare account_master_id: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare period_from: string;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare period_to: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare our_closing_balance: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare supplier_closing_balance: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare difference_amount: string;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare matched_count: number;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare unmatched_count: number;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare remarks: string | null;

  declare version: number;
}

/** purchasemgmt.supplier_statement_reconciliation_line — one entry of the supplier statement and how it matched. */
@Table({ schema: 'purchasemgmt', tableName: 'supplier_statement_reconciliation_line' })
export class SupplierStatementReconciliationLineModel extends BusinessLineModel<ISupplierStatementReconciliationLine, ISupplierStatementReconciliationLineCreation> implements ISupplierStatementReconciliationLine {
  @Column({ type: DataType.UUID, allowNull: false })
  declare supplier_statement_reconciliation_id: string;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare entry_date: string | null;

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare document_no: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare debit: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare credit: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare match_status: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare matched_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare matched_doc_id: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare our_amount: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare note: string | null;
}
