/** purchasemgmt.purchase_formula — pricing rules that derive sale rate / MRP from the purchase cost (SRD 4.11). */
export interface IPurchaseFormula {
  business_id: string;
  id: string;
  purchase_formula_code: number;
  formula_name: string;
  basis: string;
  sale_rate_operation: string;
  sale_rate_value: string;
  mrp_operation: string | null;
  mrp_value: string | null;
  rounding: string;
  cap_at_mrp: boolean;
  applies_to_type: string;
  applies_to_id: string | null;
  priority: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IPurchaseFormulaCreation = Partial<IPurchaseFormula> & Pick<IPurchaseFormula, 'business_id'>;
