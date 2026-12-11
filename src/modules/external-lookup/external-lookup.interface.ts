/** What a pincode resolves to ("Validated postal area index"). */
export interface PincodeDetails {
  pincode: string;
  /** Postal area / district, e.g. "Delhi - Central" */
  district: string | null;
  city: string | null;
  state_name: string | null;
  /** GST state code, e.g. "07" */
  state_code: string | null;
  post_offices: string[];
}

/** Taxpayer details from the GST portal ("Auto-validated via GSTN API: Active Regular Taxpayer"). */
export interface TaxpayerDetails {
  gstin: string;
  legal_name: string | null;
  trade_name: string | null;
  /** e.g. Active, Cancelled, Suspended */
  status: string | null;
  /** e.g. Regular, Composition, UN Body */
  taxpayer_type: string | null;
  constitution: string | null;
  address: string | null;
  pincode: string | null;
  state_code: string;
}

/** Looks pincodes up (India Post or a commercial pincode API). Return null when the pincode is unknown. */
export interface PincodeProvider {
  readonly name: string;
  readonly configured: boolean;
  lookup(pincode: string): Promise<PincodeDetails | null>;
}

/** Looks taxpayers up through a GST Suvidha Provider. Return null when the GSTIN is unknown. */
export interface GstPortalProvider {
  readonly name: string;
  readonly configured: boolean;
  lookup(gstin: string): Promise<TaxpayerDetails | null>;
}

/** A supplier invoice as it appears in the recipient's GSTR-2B (auto-drafted ITC statement). */
export interface Gstr2bInvoice {
  supplier_gstin: string;
  invoice_no: string;
  invoice_date: string;
  /** Return period, e.g. "112026" (MMYYYY). */
  return_period: string;
  taxable_value: string;
  igst_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  cess_amount: string;
  /** False when the supplier marked ITC unavailable (e.g. Section 17(5), POS rules). */
  itc_available: boolean;
}

/** Fetches GSTR-2B rows through a GST Suvidha Provider. Return null when the invoice is not in 2B. */
export interface Gstr2bProvider {
  readonly name: string;
  readonly configured: boolean;
  findInvoice(recipientGstin: string, supplierGstin: string, invoiceNo: string, invoiceDate: string): Promise<Gstr2bInvoice | null>;
}

export const PINCODE_PROVIDER = Symbol('PINCODE_PROVIDER');
export const GSTR2B_PROVIDER = Symbol('GSTR2B_PROVIDER');
export const GST_PORTAL_PROVIDER = Symbol('GST_PORTAL_PROVIDER');

/** Result envelope: says whether a provider is connected, so the UI can tell "unknown" from "not checked". */
export interface LookupResult<T> {
  configured: boolean;
  provider: string;
  details: T | null;
}
