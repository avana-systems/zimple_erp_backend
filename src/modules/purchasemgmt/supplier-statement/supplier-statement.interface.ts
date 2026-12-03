/** purchasemgmt.supplier_statement_reconciliation — our supplier ledger matched against the supplier's statement (SRD 4.17). */
export interface ISupplierStatementReconciliation {
  business_id: string;
  id: string;
  supplier_statement_reconciliation_code: number;
  account_master_id: string;
  period_from: string;
  period_to: string;
  our_closing_balance: string;
  supplier_closing_balance: string;
  difference_amount: string;
  matched_count: number;
  unmatched_count: number;
  status: string;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISupplierStatementReconciliationCreation = Partial<ISupplierStatementReconciliation> & Pick<ISupplierStatementReconciliation, 'business_id'>;

/** purchasemgmt.supplier_statement_reconciliation_line — one entry of the supplier statement and how it matched. */
export interface ISupplierStatementReconciliationLine {
  business_id: string;
  id: string;
  supplier_statement_reconciliation_id: string;
  entry_date: string | null;
  document_no: string | null;
  debit: string;
  credit: string;
  match_status: string;
  matched_doc_type: string | null;
  matched_doc_id: string | null;
  our_amount: string | null;
  note: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISupplierStatementReconciliationLineCreation = Partial<ISupplierStatementReconciliationLine> & Pick<ISupplierStatementReconciliationLine, 'business_id'>;
