import { DocumentStatus } from '../../../common/utils/document-status.util';
import { StockSourceDocType } from '../../inventorymgmt/stock-register/stock-register.interface';

export type PurchaseDocKind = 'order' | 'challan' | 'invoice' | 'return' | 'challan_return';

/** Columns every purchase register header shares (client Purchase*Register). */
export interface IPurchaseHeader {
  business_id: string;
  id: string;
  location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  account_master_id: string;
  supplier_gstin: string | null;
  place_of_supply: string | null;
  is_inter_state: boolean;
  bill_total: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  other_charges: string;
  other_discounts: string;
  freight: string;
  round_off: string;
  net_amount: string;
  stock_posted: boolean;
  remarks: string | null;
  status: DocumentStatus;
  posted_at: Date | null;
  posted_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

/** Columns every purchase register detail shares (client Purchase*RegisterDetails). */
export interface IPurchaseLine {
  business_id: string;
  id: string;
  line_no: number;
  item_master_id: string;
  item_barcode: string | null;
  item_child_qty: string;
  item_child_free_qty: string;
  item_child_purchase_rate: string;
  item_child_mrp: string | null;
  item_child_sales_rate: string | null;
  discount_pct: string;
  discount_amount: string;
  item_tax_master_id: string | null;
  gst_rate: string;
  cess_rate: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  line_total: string;
  batch_no: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  created_at: Date;
  updated_at: Date;
}

/** Lines of challans, invoices and returns also point at a lot. */
export interface IPurchaseLotLine extends IPurchaseLine {
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
}

/** Describes one purchase register to the shared engine. */
export interface PurchaseDocConfig {
  kind: PurchaseDocKind;
  /** Human label for messages, e.g. 'Purchase invoice'. */
  label: string;
  /** Header table / prefix, e.g. 'purchase_invoice_register'. */
  reg: string;
  /** Column stem for _no / _date, e.g. 'purchase_invoice'. */
  doc: string;
  /** Prefix of generated document numbers. */
  numberPrefix: string;
  /** Stock source type when this document can move stock. */
  sourceDocType: StockSourceDocType | null;
  /** Lines carry item_child_barcode_id / item_child_barcode. */
  hasLot: boolean;
}

export const PURCHASE_HEADER_TOTAL_KEYS = [
  'bill_total',
  'taxable_amount',
  'cgst_amount',
  'sgst_amount',
  'igst_amount',
  'cess_amount',
  'other_charges',
  'other_discounts',
  'freight',
  'round_off',
  'net_amount',
] as const;
