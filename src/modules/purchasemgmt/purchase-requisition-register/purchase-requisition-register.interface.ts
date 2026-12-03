/** purchasemgmt.purchase_requisition_register — internal request to buy (SRD 4.13). */
export interface IPurchaseRequisitionRegister {
  business_id: string;
  id: string;
  purchase_requisition_register_code: number;
  requisition_no: string;
  requisition_date: string;
  location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  required_by: string | null;
  priority: string;
  requested_by: string | null;
  status: string;
  submitted_at: Date | null;
  approved_at: Date | null;
  approved_by: string | null;
  rejection_reason: string | null;
  converted_purchase_order_id: string | null;
  remarks: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IPurchaseRequisitionRegisterCreation = Partial<IPurchaseRequisitionRegister> & Pick<IPurchaseRequisitionRegister, 'business_id'>;

/** purchasemgmt.purchase_requisition_register_details — items requested. */
export interface IPurchaseRequisitionRegisterDetails {
  business_id: string;
  id: string;
  purchase_requisition_register_id: string;
  line_no: number;
  item_master_id: string;
  required_qty: string;
  approved_qty: string | null;
  preferred_supplier_id: string | null;
  estimated_rate: string | null;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IPurchaseRequisitionRegisterDetailsCreation = Partial<IPurchaseRequisitionRegisterDetails> & Pick<IPurchaseRequisitionRegisterDetails, 'business_id'>;
