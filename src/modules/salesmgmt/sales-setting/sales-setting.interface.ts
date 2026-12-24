/** salesmgmt.sales_setting — one row per business: POS pricing, discount limits, rounding, numbering. */
export interface ISalesSetting {
  business_id: string;
  id: string;
  price_includes_tax: boolean;
  max_line_discount_pct: string;
  max_bill_discount_pct: string;
  round_off_to: string;
  allow_credit_sales: boolean;
  require_open_shift: boolean;
  bill_number_prefix: string;
  return_number_prefix: string;
  credit_note_prefix: string;
  credit_note_validity_days: number;
  quotation_validity_days: number;
  quotation_terms: string | null;
  allow_sale_above_mrp: boolean;
  scale_barcode_enabled: boolean;
  scale_barcode_prefixes: string;
  scale_plu_length: number;
  scale_value_type: string;
  scale_value_decimals: number;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ISalesSettingCreation = Partial<ISalesSetting> & Pick<ISalesSetting, 'business_id'>;
