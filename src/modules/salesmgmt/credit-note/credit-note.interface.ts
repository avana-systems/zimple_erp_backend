/** salesmgmt.credit_note — store credit issued to a customer (returns or manual adjustments), redeemable as a payment (SRD 3.22). */
export interface ICreditNote {
  business_id: string;
  id: string;
  credit_note_code: number;
  credit_note_no: string;
  customer_master_id: string | null;
  location_master_id: string;
  credit_note_date: string;
  reason: string;
  source_doc_type: string;
  source_doc_id: string | null;
  amount: string;
  balance: string;
  valid_until: string | null;
  status: string;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ICreditNoteCreation = Partial<ICreditNote> & Pick<ICreditNote, 'business_id'>;
