import { D, Decimal, money } from '../../../common/utils/money.util';

export interface SalesTaxInput {
  qty: string;
  rate: string;
  /** Wins over discount_amount. */
  discount_pct?: string | null;
  discount_amount?: string | null;
  gst_rate: string;
  cess_rate: string;
  /** Rate already contains GST (retail MRP style). */
  inclusive: boolean;
  interState: boolean;
}

export interface SalesTaxResult {
  gross: string;
  discount_pct: string;
  discount_amount: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  item_row_total: string;
}

export interface SalesTotals {
  bill_total: string;
  discount_total: string;
  taxable_amount: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  other_charges: string;
  other_discounts: string;
  round_off: string;
  total_amount: string;
}

/**
 * GST on one sales line. Inclusive rates are split back into taxable value + tax so that
 * taxable + tax = amount charged; exclusive rates add tax on top. CGST/SGST halves intra-state, IGST inter-state.
 */
export function computeSalesLine(i: SalesTaxInput): SalesTaxResult {
  const gross = new Decimal(money(D(i.qty).times(i.rate)));
  const discount = i.discount_pct ? new Decimal(money(gross.times(i.discount_pct).div(100))) : D(i.discount_amount);

  if (discount.isNegative() || discount.gt(gross)) throw new RangeError('Discount must be between 0 and the line amount');

  const net = gross.minus(discount);
  const gst = D(i.gst_rate);
  const cessRate = D(i.cess_rate);
  let taxable: Decimal;
  let cess: Decimal;
  let gstAmount: Decimal;

  if (i.inclusive) {
    taxable = new Decimal(money(net.times(100).div(D(100).plus(gst).plus(cessRate))));
    cess = new Decimal(money(taxable.times(cessRate).div(100)));
    gstAmount = net.minus(taxable).minus(cess);
  } else {
    taxable = net;
    cess = new Decimal(money(taxable.times(cessRate).div(100)));
    gstAmount = new Decimal(money(taxable.times(gst).div(100)));
  }

  const cgst = i.interState ? new Decimal(0) : new Decimal(money(gstAmount.div(2)));
  const sgst = i.interState ? new Decimal(0) : gstAmount.minus(cgst);
  const igst = i.interState ? gstAmount : new Decimal(0);

  return {
    gross: money(gross),
    discount_pct: i.discount_pct ? D(i.discount_pct).toFixed(4) : gross.isZero() ? '0.0000' : discount.div(gross).times(100).toFixed(4),
    discount_amount: money(discount),
    taxable_value: money(taxable),
    cgst_amount: money(cgst),
    sgst_amount: money(sgst),
    igst_amount: money(igst),
    cess_amount: money(cess),
    item_row_total: money(taxable.plus(cgst).plus(sgst).plus(igst).plus(cess)),
  };
}

/** Bill totals; other_discounts reduce the amount payable (after tax), round off to `roundTo` (0 = none). */
export function computeSalesTotals(lines: SalesTaxResult[], other: { other_charges?: string | null; other_discounts?: string | null }, roundTo: string): SalesTotals {
  const sum = (k: keyof SalesTaxResult) => lines.reduce((acc, l) => acc.plus(l[k]), new Decimal(0));
  const otherCharges = D(other.other_charges);
  const otherDiscounts = D(other.other_discounts);
  const beforeRound = sum('item_row_total').plus(otherCharges).minus(otherDiscounts);

  if (beforeRound.isNegative()) throw new RangeError('Discounts exceed the bill amount');

  const step = D(roundTo);
  const rounded = step.gt(0) ? beforeRound.div(step).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).times(step) : beforeRound;

  return {
    bill_total: money(sum('gross')),
    discount_total: money(sum('discount_amount')),
    taxable_amount: money(sum('taxable_value')),
    cgst_amount: money(sum('cgst_amount')),
    sgst_amount: money(sum('sgst_amount')),
    igst_amount: money(sum('igst_amount')),
    cess_amount: money(sum('cess_amount')),
    other_charges: money(otherCharges),
    other_discounts: money(otherDiscounts),
    round_off: money(rounded.minus(beforeRound)),
    total_amount: money(rounded),
  };
}
