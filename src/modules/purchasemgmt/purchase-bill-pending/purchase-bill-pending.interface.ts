/** purchasemgmt.purchase_bill_pending — a held purchase bill ("Hold Bill (F6)"), the entry form as typed. */
export interface IPurchaseBillPending {
  business_id: string;
  id: string;
  pending_bill_ref: string;
  pending_bill_name: string | null;
  location_master_id: string;
  account_master_id: string | null;
  purchase_invoice_no: string | null;
  line_count: number;
  total_qty: string;
  approx_total: string;
  payload: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
}

export type IPurchaseBillPendingCreation = Partial<IPurchaseBillPending> &
  Pick<IPurchaseBillPending, 'business_id' | 'pending_bill_ref' | 'location_master_id' | 'payload'>;
