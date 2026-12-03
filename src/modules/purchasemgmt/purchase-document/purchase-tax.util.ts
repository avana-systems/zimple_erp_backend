import { D, Decimal, money } from '../../../common/utils/money.util';

export interface TaxLineInput {
  item_child_qty: string;
  item_child_free_qty?: string | null;
  item_child_purchase_rate: string;
  /** Wins over discount_amount when both are sent. */
  discount_pct?: string | null;
  discount_amount?: string | null;
  gst_rate: string;
  cess_rate: string;
}

export interface TaxLineResult {
  gross: string;
  discount_pct: string;
  discount_amount: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  line_total: string;
  /** Landed unit cost for the lot: taxable value spread over paid + free quantity (4 dp). */
  unit_cost: string;
}

export interface HeaderCharges {
  other_charges?: string | null;
  other_discounts?: string | null;
  freight?: string | null;
  /** When omitted, net is rounded to the nearest rupee. */
  round_off?: string | null;
}

export interface DocumentTotals {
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
}

/**
 * GST for one purchase line (SRD §3.4): intra-state splits the rate into CGST + SGST halves,
 * inter-state charges IGST; cess on the taxable value. Free quantity is not charged.
 */
export function computeTaxLine(line: TaxLineInput, interState: boolean): TaxLineResult {
  const qty = D(line.item_child_qty);
  const free = D(line.item_child_free_qty);
  const gross = new Decimal(money(qty.times(line.item_child_purchase_rate)));
  const pct = D(line.discount_pct);
  const discount = line.discount_pct ? new Decimal(money(gross.times(pct).div(100))) : D(line.discount_amount);

  if (discount.isNegative() || discount.gt(gross)) {
    throw new RangeError('Discount must be between 0 and the line amount');
  }

  const taxable = gross.minus(discount);
  const rate = D(line.gst_rate);
  const half = new Decimal(money(taxable.times(rate).div(200)));
  const igst = interState ? new Decimal(money(taxable.times(rate).div(100))) : new Decimal(0);
  const cgst = interState ? new Decimal(0) : half;
  const cess = new Decimal(money(taxable.times(line.cess_rate).div(100)));
  const units = qty.plus(free);

  return {
    gross: money(gross),
    discount_pct: line.discount_pct ? pct.toFixed(4) : gross.isZero() ? '0.0000' : discount.div(gross).times(100).toFixed(4),
    discount_amount: money(discount),
    taxable_value: money(taxable),
    cgst_amount: money(cgst),
    sgst_amount: money(cgst),
    igst_amount: money(igst),
    cess_amount: money(cess),
    line_total: money(taxable.plus(cgst).plus(cgst).plus(igst).plus(cess)),
    unit_cost: units.isZero() ? '0.0000' : taxable.div(units).toFixed(4),
  };
}

/** Header totals from computed lines plus header-level charges. */
export function computeTotals(lines: TaxLineResult[], charges: HeaderCharges): DocumentTotals {
  const sum = (key: keyof TaxLineResult) => lines.reduce((acc, l) => acc.plus(l[key]), new Decimal(0));
  const taxable = sum('taxable_value');
  const cgst = sum('cgst_amount');
  const sgst = sum('sgst_amount');
  const igst = sum('igst_amount');
  const cess = sum('cess_amount');
  const other = D(charges.other_charges);
  const otherDiscounts = D(charges.other_discounts);
  const freight = D(charges.freight);
  const beforeRound = taxable.plus(cgst).plus(sgst).plus(igst).plus(cess).plus(other).plus(freight).minus(otherDiscounts);
  const roundOff = charges.round_off !== undefined && charges.round_off !== null
    ? D(charges.round_off)
    : beforeRound.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).minus(beforeRound);

  if (roundOff.abs().gte(1)) throw new RangeError('Round off must be less than 1.00');

  return {
    bill_total: money(sum('gross')),
    taxable_amount: money(taxable),
    cgst_amount: money(cgst),
    sgst_amount: money(sgst),
    igst_amount: money(igst),
    cess_amount: money(cess),
    other_charges: money(other),
    other_discounts: money(otherDiscounts),
    freight: money(freight),
    round_off: money(roundOff),
    net_amount: money(beforeRound.plus(roundOff)),
  };
}
