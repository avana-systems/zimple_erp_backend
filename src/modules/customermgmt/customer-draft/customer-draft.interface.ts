/** customermgmt.customer_draft row — a customer form saved with "Save Draft" (not validated). */
export interface ICustomerDraft {
  business_id: string;
  id: string;
  customer_master_id: string | null;
  draft_title: string | null;
  payload: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string | null;
}

export type ICustomerDraftCreation = Pick<ICustomerDraft, 'business_id' | 'payload' | 'created_by'> &
  Partial<Pick<ICustomerDraft, 'customer_master_id' | 'draft_title'>>;
