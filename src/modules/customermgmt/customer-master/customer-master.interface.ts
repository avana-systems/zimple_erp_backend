import { TaxpayerDetails } from '../../external-lookup/external-lookup.interface';

/** Create & Edit Customer screen: "Customer Type *". */
export const CUSTOMER_TYPES = [
  { value: 'b2b_wholesale', label: 'B2B Wholesale', hint: 'Registered businesses with GSTIN, tax credit invoicing, and bulk dispatch linkage.' },
  { value: 'b2c_retail', label: 'B2C Retail', hint: 'Walk-in consumers, instant cash/UPI billing, and consumer loyalty programs.' },
  { value: 'institutional', label: 'Institutional / Govt', hint: 'Tax-exempt tenders, universities, embassies, and specialized corporate contracts.' },
] as const;

export const CUSTOMER_TIERS = [
  { value: 'standard', label: 'Standard' },
  { value: 'silver', label: 'Silver' },
  { value: 'gold', label: 'Gold' },
  { value: 'platinum', label: 'Platinum' },
  { value: 'vip', label: 'VIP' },
  { value: 'enterprise', label: 'Enterprise' },
] as const;

/** "Credit Period / Payment Terms" presets; any 0–365 days is accepted. */
export const CREDIT_PERIOD_PRESETS = [
  { value: 0, label: 'Immediate (Cash)' },
  { value: 7, label: '7 Days (Net 7)' },
  { value: 15, label: '15 Days (Net 15)' },
  { value: 30, label: '30 Days (Net 30)' },
  { value: 45, label: '45 Days (Net 45)' },
  { value: 60, label: '60 Days (Net 60)' },
  { value: 90, label: '90 Days (Net 90)' },
] as const;

export type CustomerType = (typeof CUSTOMER_TYPES)[number]['value'];
export type CustomerTier = (typeof CUSTOMER_TIERS)[number]['value'];
export const CUSTOMER_TYPE_VALUES = CUSTOMER_TYPES.map((t) => t.value);
export const CUSTOMER_TIER_VALUES = CUSTOMER_TIERS.map((t) => t.value);

/** customermgmt.customer_master — customers (client CustomerMaster); credit customers get a ledger under Sundry Debtors. */
export interface ICustomerMaster {
  business_id: string;
  id: string;
  customer_master_code: number;
  customer_name: string;
  customer_contact_person: string | null;
  customer_account_id: string | null;
  customer_phone: string | null;
  customer_whatsapp: string | null;
  customer_is_whatsapp_same: boolean;
  customer_add1: string | null;
  customer_add2: string | null;
  customer_city: string | null;
  customer_district: string | null;
  customer_pincode: string | null;
  customer_state_code: string | null;
  customer_gstin: string | null;
  /** Last GST portal check (null when never checked, or the GSTIN changed and could not be checked). */
  customer_gstin_status: string | null;
  customer_gstin_taxpayer_type: string | null;
  customer_gstin_legal_name: string | null;
  customer_gstin_verified_at: Date | null;
  customer_glos_lat: string | null;
  customer_glos_lang: string | null;
  customer_email: string | null;
  customer_ebill_auto: boolean;
  customer_type: CustomerType;
  customer_tier: CustomerTier;
  /** Loyalty points balance; changed only through customer_loyalty_ledger. */
  customer_loyalty_points: number;
  customer_allow_credit: boolean;
  customer_credit_limit: string | null;
  customer_credit_days: number;
  customer_birthdate: string | null;
  customer_anniversary: string | null;
  customer_location_id: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ICustomerMasterCreation = Partial<ICustomerMaster> & Pick<ICustomerMaster, 'business_id'>;

export const CUSTOMER_AUDIT_ACTIONS = ['create', 'quick_add', 'update', 'gstin_verify'] as const;
export type CustomerAuditAction = (typeof CUSTOMER_AUDIT_ACTIONS)[number];
export type CustomerAuditChanges = Record<string, { from: unknown; to: unknown }>;

/** customermgmt.customer_master_audit row. */
export interface ICustomerMasterAudit {
  business_id: string;
  id: string;
  customer_master_id: string;
  action: CustomerAuditAction;
  customer_version: number | null;
  changes: CustomerAuditChanges;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
}

export type ICustomerMasterAuditCreation = Pick<ICustomerMasterAudit, 'business_id' | 'customer_master_id' | 'action' | 'changes'> &
  Partial<ICustomerMasterAudit>;

/** GET /customer-masters/:id/audit entry. */
export interface CustomerAuditEntry {
  id: string;
  action: CustomerAuditAction;
  customer_version: number | null;
  changes: CustomerAuditChanges;
  changed_fields: string[];
  created_at: Date;
  created_by: string | null;
  created_by_name: string | null;
}

/** GET /customer-masters/supply-type: "Place of Supply Rules (POS/E-Way)". */
export interface CustomerSupplyType {
  origin_location_id: string;
  origin_state_code: string | null;
  place_of_supply_state_code: string;
  place_of_supply_state_name: string | null;
  supply_type: 'intra_state' | 'inter_state';
  tax_split: 'CGST+SGST' | 'IGST';
  label: string;
}

/** POST /customer-masters/:id/gstin/verify */
export interface CustomerGstinVerification {
  portal_configured: boolean;
  provider: string;
  /** false when the portal is not connected or did not answer; the saved check is then left as it was. */
  checked: boolean;
  customer_gstin: string;
  customer_gstin_status: string | null;
  customer_gstin_taxpayer_type: string | null;
  customer_gstin_legal_name: string | null;
  customer_gstin_verified_at: Date | null;
  /** true when the portal says Active. */
  is_active_taxpayer: boolean | null;
  portal_details: TaxpayerDetails | null;
}

/** Directory tab counts (active customers). */
export interface CustomerSummary {
  all: number;
  b2b_wholesale: number;
  b2c_retail: number;
  institutional: number;
  credit_active: number;
}

/** "Live Credit Health Snapshot" on the edit screen. Amounts are decimal strings. */
export interface CreditHealth {
  allow_credit: boolean;
  credit_limit: string | null;
  current_outstanding: string;
  available_credit: string | null;
  utilization_pct: number | null;
  overdue_invoices: number;
  overdue_amount: string;
  credit_days: number;
  status: 'healthy' | 'warning' | 'overdue' | 'over_limit' | 'credit_disabled';
}

/** GET /customer-masters/gstin/:gstin */
export interface CustomerGstinCheck {
  id: string;
  kind: 'gstin' | 'uin';
  valid: true;
  state_code: string;
  state_name: string | null;
  pan: string | null;
  /** A customer of this business that already has this GSTIN / UIN (GSTINs are unique per business). */
  existing_customer: { id: string; customer_master_code: number; customer_name: string } | null;
  /** false until a GST Suvidha Provider is connected. */
  portal_configured: boolean;
  /** Legal name, status ("Active Regular Taxpayer"), address from the GST portal, when connected. */
  portal_details: TaxpayerDetails | null;
}

export type StatementEntryType = 'opening' | 'bill' | 'payment' | 'receipt' | 'return';

/** One line of the customer ledger statement. Amounts are decimal strings. */
export interface StatementEntry {
  entry_date: string;
  entry_type: StatementEntryType;
  reference: string | null;
  document_id: string | null;
  particulars: string;
  debit: string;
  credit: string;
  balance: string;
}

export interface CustomerStatement {
  customer: { id: string; customer_master_code: number; customer_name: string; customer_gstin: string | null; customer_phone: string | null };
  from: string;
  to: string;
  opening_balance: string;
  total_debit: string;
  total_credit: string;
  closing_balance: string;
  /** Sum of balance due on posted bills today; equals closing_balance when the period runs to today. */
  outstanding_now: string;
  entries: StatementEntry[];
  open_credit_notes: { credit_note_no: string; balance: string; valid_until: string | null }[];
}
