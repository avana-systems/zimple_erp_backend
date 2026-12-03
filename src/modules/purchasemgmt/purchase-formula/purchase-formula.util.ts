import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, Decimal, money } from '../../../common/utils/money.util';

export interface FormulaRule {
  id: string;
  formula_name: string;
  basis: 'purchase_rate' | 'landed_cost' | 'mrp';
  sale_rate_operation: 'markup_pct' | 'markdown_pct' | 'margin_pct';
  sale_rate_value: string;
  mrp_operation: 'markup_pct' | null;
  mrp_value: string | null;
  rounding: 'none' | 'nearest_1' | 'nearest_5' | 'nearest_10' | 'end_9';
  cap_at_mrp: boolean;
}

export interface FormulaPrice {
  purchase_formula_id: string;
  formula_name: string;
  item_child_sales_rate: string;
  item_child_mrp: string | null;
}

function round(value: Decimal, rule: FormulaRule['rounding']): Decimal {
  switch (rule) {
    case 'nearest_1':
      return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    case 'nearest_5':
      return value.div(5).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(5);
    case 'nearest_10':
      return value.div(10).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(10);
    case 'end_9': {
      // Next price ending in 9 at or above the value (e.g. 103.40 → 109, 99.20 → 99).
      const nine = value.div(10).floor().times(10).plus(9);

      return nine.gte(value) ? nine : nine.plus(10);
    }
    default:
      return new Decimal(money(value));
  }
}

/** Applies one formula: sale rate (and MRP when missing) from the purchase rate, landed cost or MRP. */
export function priceWithFormula(rule: FormulaRule, input: { purchase_rate: string; landed_cost: string; mrp: string | null }): FormulaPrice | null {
  const base = rule.basis === 'mrp' ? (input.mrp ? D(input.mrp) : null) : D(rule.basis === 'landed_cost' ? input.landed_cost : input.purchase_rate);

  if (!base) return null;

  const v = D(rule.sale_rate_value);
  let sale =
    rule.sale_rate_operation === 'markup_pct' ? base.times(D(100).plus(v)).div(100)
    : rule.sale_rate_operation === 'markdown_pct' ? base.times(D(100).minus(v)).div(100)
    : v.gte(100) ? base : base.div(D(100).minus(v).div(100));

  let mrp = input.mrp ? D(input.mrp) : null;

  if (!mrp && rule.mrp_operation === 'markup_pct' && rule.mrp_value) mrp = round(base.times(D(100).plus(rule.mrp_value)).div(100), rule.rounding);

  sale = round(sale, rule.rounding);
  if (rule.cap_at_mrp && mrp && sale.gt(mrp)) sale = mrp;

  return { purchase_formula_id: rule.id, formula_name: rule.formula_name, item_child_sales_rate: money(sale), item_child_mrp: mrp ? money(mrp) : null };
}

/** The most specific active formula for an item: item > group > category > brand > company > all, then priority. */
export async function findFormula(sequelize: Sequelize, businessId: string, itemId: string, transaction?: Transaction): Promise<FormulaRule | null> {
  const [rule] = await sequelize.query<FormulaRule>(
    `SELECT f.* FROM purchasemgmt.purchase_formula f
       JOIN inventorymgmt.item_master im ON im.business_id = f.business_id AND im.id = $2
       LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
      WHERE f.business_id = $1 AND f.is_active AND (
            f.applies_to_type = 'all'
         OR (f.applies_to_type = 'item' AND f.applies_to_id = im.id)
         OR (f.applies_to_type = 'group' AND f.applies_to_id = im.item_group_id)
         OR (f.applies_to_type = 'category' AND f.applies_to_id = im.item_category_id)
         OR (f.applies_to_type = 'brand' AND f.applies_to_id = im.item_brand_id)
         OR (f.applies_to_type = 'company' AND f.applies_to_id = b.company_id))
      ORDER BY CASE f.applies_to_type WHEN 'item' THEN 6 WHEN 'group' THEN 5 WHEN 'category' THEN 4 WHEN 'brand' THEN 3 WHEN 'company' THEN 2 ELSE 1 END DESC,
               f.priority DESC, f.purchase_formula_code
      LIMIT 1`,
    { bind: [businessId, itemId], type: QueryTypes.SELECT, transaction },
  );

  return rule ?? null;
}
