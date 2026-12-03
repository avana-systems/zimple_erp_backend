/** salesmgmt.day_end_closing — closes a business date at a location; no more bills or returns for it (SRD 3.18). */
export interface IDayEndClosing {
  business_id: string;
  id: string;
  day_end_closing_code: number;
  location_master_id: string;
  business_date: string;
  bills_count: number;
  returns_count: number;
  voids_count: number;
  gross_sales: string;
  returns_total: string;
  net_sales: string;
  taxable_amount: string;
  tax_amount: string;
  cash_expected: string;
  cash_counted: string | null;
  cash_difference: string | null;
  tender_summary: Record<string, unknown> | null;
  remarks: string | null;
  status: string;
  closed_at: Date;
  closed_by: string | null;
  reopened_at: Date | null;
  reopened_by: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IDayEndClosingCreation = Partial<IDayEndClosing> & Pick<IDayEndClosing, 'business_id'>;
