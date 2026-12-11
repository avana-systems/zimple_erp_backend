import { gs1CheckDigit } from '../../../common/utils/barcode.util';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { computeSalesLine, SalesTaxResult } from './sales-tax.util';

/** A built bill line row (the fields repricing needs). */
export interface PricedRow {
  item_qty: unknown;
  item_sale_rate: unknown;
  discount_amount: unknown;
  item_gst_rate: unknown;
  cess_rate: unknown;
  [key: string]: unknown;
}

/** qty × rate − every discount already on the line, in rate terms. */
export function lineNet(row: PricedRow): Decimal {
  return new Decimal(money(D(row.item_qty as string).times(row.item_sale_rate as string))).minus(row.discount_amount as string);
}

/**
 * Adds `extra` to the line's discount and recomputes GST on the lower value (GST is due on the value after
 * discounts shown on the invoice). Writes the new amounts into `row` and returns the tax result.
 * discount_pct becomes the line's total effective discount, so a later return refunds what was paid.
 */
export function addLineDiscount(row: PricedRow, extra: Decimal.Value, inclusive: boolean, interState: boolean): SalesTaxResult {
  const tax = computeSalesLine({
    qty: row.item_qty as string,
    rate: row.item_sale_rate as string,
    discount_amount: money(D(row.discount_amount as string).plus(extra)),
    gst_rate: row.item_gst_rate as string,
    cess_rate: row.cess_rate as string,
    inclusive,
    interState,
  });

  Object.assign(row, {
    discount_pct: tax.discount_pct,
    discount_amount: tax.discount_amount,
    taxable_value: tax.taxable_value,
    cgst_amount: tax.cgst_amount,
    sgst_amount: tax.sgst_amount,
    igst_amount: tax.igst_amount,
    cess_amount: tax.cess_amount,
    item_row_total: tax.item_row_total,
  });

  return tax;
}

export interface ScaleSettings {
  scale_barcode_enabled: boolean;
  scale_barcode_prefixes: string;
  scale_plu_length: number;
  scale_value_type: string;
  scale_value_decimals: number;
}

export interface ScaleLabel {
  plu: string;
  /** Weight in the item's unit (weight labels). */
  qty: string | null;
  /** Price printed on the label (price labels). */
  amount: string | null;
}

/**
 * Weighing-scale EAN-13 label: 2-digit prefix + PLU (scale_plu_length) + value + check digit, e.g.
 * 21 00014 01250 c = PLU 14, 1.250 kg. Returns null when the code is not a scale label.
 */
export function parseScaleLabel(s: ScaleSettings, code: string): ScaleLabel | null {
  const value = code.trim();

  if (!s.scale_barcode_enabled || !/^\d{13}$/.test(value)) return null;
  if (!s.scale_barcode_prefixes.split(',').map((p) => p.trim()).includes(value.slice(0, 2))) return null;
  if (gs1CheckDigit(value.slice(0, 12)) !== Number(value[12])) return null;

  const pluEnd = 2 + s.scale_plu_length;
  const plu = String(Number(value.slice(2, pluEnd)));
  const raw = D(value.slice(pluEnd, 12)).div(D(10).pow(s.scale_value_decimals));

  if (raw.lte(0)) return null;

  return s.scale_value_type === 'price' ? { plu, qty: null, amount: money(raw) } : { plu, qty: raw.toFixed(3), amount: null };
}
