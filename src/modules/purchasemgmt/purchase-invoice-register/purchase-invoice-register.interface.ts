import { IPurchaseHeader, IPurchaseLotLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** "Payment / Credit Terms" of a bill: Credit (Net n days), Bank / NEFT, Cheque, Advance Adj. */
export const PURCHASE_PAYMENT_MODES = ['credit', 'bank', 'cheque', 'advance_adjust'] as const;
export type PurchasePaymentMode = (typeof PURCHASE_PAYMENT_MODES)[number];

/** "GSTR-2B ITC Match" state of a bill. not_applicable: unregistered supplier / no ITC. */
export const ITC_STATUSES = ['pending', 'matched', 'mismatch', 'not_in_2b', 'not_applicable'] as const;
export type ItcStatus = (typeof ITC_STATUSES)[number];

/** Prefix of our own bill number (purchase_entry_no), e.g. PINV/2026-27/00001. */
export const PURCHASE_ENTRY_NO_PREFIX = 'PINV';

/** purchasemgmt.purchase_invoice_register row (client PurchaseInvoiceRegister). */
export interface IPurchaseInvoiceRegister extends IPurchaseHeader {
  purchase_invoice_register_code: number;
  purchase_invoice_no: string | null;
  purchase_invoice_date: string;
  purchase_order_register_id: string | null;
  purchase_challan_register_id: string | null;
  due_date: string | null;
  purchase_entry_no: string | null;
  payment_mode: PurchasePaymentMode;
  mode_of_payment_id: string | null;
  payment_reference_no: string | null;
  cheque_date: string | null;
  supplier_payment_id: string | null;
  eway_bill_no: string | null;
  eway_bill_date: string | null;
  supplier_irn: string | null;
  supplier_ack_no: string | null;
  vehicle_no: string | null;
  transporter_name: string | null;
  itc_status: ItcStatus;
  itc_checked_at: Date | null;
  itc_remarks: string | null;
  counter_master_id: string | null;
}

/** purchasemgmt.purchase_invoice_register_details row (client PurchaseInvoiceRegisterDetails). */
export interface IPurchaseInvoiceRegisterDetails extends IPurchaseLotLine {
  purchase_invoice_register_id: string;
  purchase_challan_register_details_id: string | null;
}

export const PURCHASE_INVOICE_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'invoice',
  label: 'Purchase invoice',
  reg: 'purchase_invoice_register',
  doc: 'purchase_invoice',
  numberPrefix: 'PI',
  sourceDocType: 'purchase_invoice',
  hasLot: true,
};
