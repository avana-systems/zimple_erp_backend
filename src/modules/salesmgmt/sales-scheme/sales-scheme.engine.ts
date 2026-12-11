import { D, Decimal, money } from '../../../common/utils/money.util';

/**
 * Pure POS scheme / coupon arithmetic (no database). Amounts are in the same terms as the line rates:
 * tax-inclusive when sale rates include GST, pre-tax otherwise. Every discount produced here is later
 * folded into the line's discount before GST (see sales-pricing.util), so tax is charged on what is paid.
 */

export type SchemeTargetType = 'item' | 'category' | 'group' | 'sub_group' | 'brand';

export interface SchemeTarget {
  target_type: SchemeTargetType;
  target_id: string;
}

export interface SchemeRule {
  id: string;
  scheme_name: string;
  scheme_label: string | null;
  scheme_type: 'multi_buy' | 'buy_x_get_y' | 'item_discount' | 'bill_discount';
  benefit_type: 'fixed_price' | 'amount_off' | 'percent_off' | 'free';
  benefit_value: string;
  buy_qty: string | null;
  get_qty: string | null;
  max_discount: string | null;
  min_bill_amount: string | null;
  priority: number;
  buy: SchemeTarget[];
  get: SchemeTarget[];
}

export interface SchemeLine {
  /** Position in the built bill lines. */
  index: number;
  item_master_id: string;
  item_category_id: string | null;
  item_group_id: string | null;
  item_sub_group_id: string | null;
  item_brand_id: string | null;
  qty: string;
  rate: string;
  /** qty × rate − manual line discount. */
  net: string;
  /** false when the cashier gave a manual line discount: schemes do not stack on it. */
  eligible: boolean;
}

export interface LineSchemeDiscount {
  index: number;
  amount: string;
  scheme_id: string;
  scheme_name: string;
  label: string;
  /** Units of this line given free by a buy_x_get_y "free" scheme ("Free Promotional Qty"); '0' otherwise. */
  free_qty: string;
}

export interface CouponRule {
  id: string;
  coupon_code: string;
  discount_type: 'percent' | 'amount';
  discount_value: string;
  max_discount: string | null;
  min_bill_amount: string | null;
}

const ZERO = new Decimal(0);

export function matchesTargets(targets: SchemeTarget[], line: SchemeLine): boolean {
  if (!targets.length) return true;

  return targets.some((t) => {
    switch (t.target_type) {
      case 'item':
        return t.target_id === line.item_master_id;
      case 'category':
        return t.target_id === line.item_category_id;
      case 'group':
        return t.target_id === line.item_group_id;
      case 'sub_group':
        return t.target_id === line.item_sub_group_id;
      case 'brand':
        return t.target_id === line.item_brand_id;
      default:
        return false;
    }
  });
}

/**
 * Splits `amount` over `weights` proportionally, in paise; the rounding remainder goes to the largest weight.
 * Never gives a share above its weight when amount <= Σ weights.
 */
export function allocate(amount: Decimal.Value, weights: Decimal.Value[]): Decimal[] {
  const total = weights.reduce<Decimal>((acc, w) => acc.plus(w), ZERO);
  const target = new Decimal(money(amount));

  if (total.lte(0) || target.lte(0)) return weights.map(() => ZERO);

  const shares = weights.map((w) => new Decimal(money(target.times(w).div(total))));
  const diff = target.minus(shares.reduce((acc, s) => acc.plus(s), ZERO));

  if (!diff.isZero()) {
    let big = 0;

    weights.forEach((w, i) => {
      if (D(w).gt(weights[big])) big = i;
    });
    shares[big] = shares[big].plus(diff);
  }

  return shares;
}

const byItem = (lines: SchemeLine[]) => {
  const groups = new Map<string, SchemeLine[]>();

  for (const l of lines) groups.set(l.item_master_id, [...(groups.get(l.item_master_id) ?? []), l]);

  return [...groups.values()];
};

const sumQty = (lines: SchemeLine[]) => lines.reduce((acc, l) => acc.plus(l.qty), ZERO);
const sumNet = (lines: SchemeLine[]) => lines.reduce((acc, l) => acc.plus(l.net), ZERO);
const sumGross = (lines: SchemeLine[]) => lines.reduce((acc, l) => acc.plus(D(l.qty).times(l.rate)), ZERO);

const cap = (amount: Decimal, rule: SchemeRule, limit: Decimal) => {
  let out = Decimal.max(amount, ZERO);

  if (rule.max_discount) out = Decimal.min(out, rule.max_discount);

  return Decimal.min(out, limit);
};

interface Application {
  rule: SchemeRule;
  shares: Map<number, Decimal>;
  total: Decimal;
  /** Free units per line index (buy_x_get_y with benefit 'free', when max_discount did not cut the value). */
  free?: Map<number, Decimal>;
}

/** Same-item buy_x_get_y: free units go to the cheapest lot slices first (as itemBenefit prices them). */
function sameItemFreeUnits(rule: SchemeRule, slices: SchemeLine[]): Map<number, Decimal> {
  const buy = D(rule.buy_qty ?? 0);
  const get = D(rule.get_qty ?? 0);
  const out = new Map<number, Decimal>();

  if (buy.lte(0) || get.lte(0)) return out;

  let free = sumQty(slices).div(buy.plus(get)).floor().times(get);

  for (const l of [...slices].sort((a, b) => D(a.rate).comparedTo(b.rate))) {
    if (free.lte(0)) break;

    const units = Decimal.min(free, l.qty);

    out.set(l.index, units);
    free = free.minus(units);
  }

  return out;
}

/** Discount for one item (its lot slices) under a multi_buy / same-item buy_x_get_y / item_discount rule. */
function itemBenefit(rule: SchemeRule, slices: SchemeLine[]): Decimal {
  const qty = sumQty(slices);
  const value = D(rule.benefit_value);
  const buy = D(rule.buy_qty ?? 1);
  const avgRate = qty.gt(0) ? sumGross(slices).div(qty) : ZERO;

  switch (rule.scheme_type) {
    case 'multi_buy': {
      if (buy.lte(0)) return ZERO;

      const sets = qty.div(buy).floor();

      if (sets.lte(0)) return ZERO;

      const setValue = buy.times(avgRate);

      if (rule.benefit_type === 'fixed_price') return Decimal.max(setValue.minus(value), ZERO).times(sets);
      if (rule.benefit_type === 'amount_off') return value.times(sets);
      if (rule.benefit_type === 'percent_off') return setValue.times(value).div(100).times(sets);

      return ZERO;
    }
    case 'buy_x_get_y': {
      const get = D(rule.get_qty ?? 0);

      if (buy.lte(0) || get.lte(0)) return ZERO;

      const sets = qty.div(buy.plus(get)).floor();
      const cheapest = slices.reduce((min, l) => Decimal.min(min, l.rate), D(slices[0].rate));
      const factor = rule.benefit_type === 'free' ? new Decimal(1) : rule.benefit_type === 'percent_off' ? value.div(100) : ZERO;

      return sets.times(get).times(cheapest).times(factor);
    }
    case 'item_discount': {
      if (qty.lt(buy)) return ZERO;
      if (rule.benefit_type === 'percent_off') return sumNet(slices).times(value).div(100);
      if (rule.benefit_type === 'amount_off') return value.times(qty);
      if (rule.benefit_type === 'fixed_price') return slices.reduce((acc, l) => acc.plus(Decimal.max(D(l.rate).minus(value), ZERO).times(l.qty)), ZERO);

      return ZERO;
    }
    default:
      return ZERO;
  }
}

function spread(rule: SchemeRule, slices: SchemeLine[], amount: Decimal): Application | null {
  const total = new Decimal(money(cap(amount, rule, sumNet(slices))));

  if (total.lte(0)) return null;

  const parts = allocate(total, slices.map((s) => s.net));

  return { rule, shares: new Map(slices.map((s, i) => [s.index, parts[i]])), total };
}

/** Buy X (buy targets) get Y of other items (get targets) free / at a percentage off, cheapest units first. */
function crossItemBenefit(rule: SchemeRule, lines: SchemeLine[]): Application | null {
  const buyLines = lines.filter((l) => matchesTargets(rule.buy, l));
  const getLines = lines.filter((l) => rule.get.length && matchesTargets(rule.get, l)).sort((a, b) => D(a.rate).comparedTo(b.rate));
  const buy = D(rule.buy_qty ?? 0);
  const get = D(rule.get_qty ?? 0);

  if (buy.lte(0) || get.lte(0) || !buyLines.length || !getLines.length) return null;

  let free = sumQty(buyLines).div(buy).floor().times(get);
  const factor = rule.benefit_type === 'free' ? new Decimal(1) : rule.benefit_type === 'percent_off' ? D(rule.benefit_value).div(100) : ZERO;
  const shares = new Map<number, Decimal>();
  const freeUnits = new Map<number, Decimal>();

  for (const l of getLines) {
    if (free.lte(0)) break;

    const units = Decimal.min(free, l.qty);
    const amount = Decimal.min(new Decimal(money(units.times(l.rate).times(factor))), l.net);

    if (amount.gt(0)) shares.set(l.index, amount);
    if (amount.gt(0) && rule.benefit_type === 'free') freeUnits.set(l.index, units);
    free = free.minus(units);
  }

  let total = [...shares.values()].reduce((acc, s) => acc.plus(s), ZERO);
  let capped = false;

  if (rule.max_discount && total.gt(rule.max_discount)) {
    const keys = [...shares.keys()];
    const parts = allocate(rule.max_discount, keys.map((k) => shares.get(k)!));

    keys.forEach((k, i) => shares.set(k, parts[i]));
    total = D(rule.max_discount);
    capped = true;
  }

  return total.gt(0) ? { rule, shares, total, free: capped ? undefined : freeUnits } : null;
}

/**
 * Item-level schemes. Each candidate is evaluated alone; then the highest priority (and within it the biggest
 * saving) wins, and a line takes at most one scheme. Lines with a manual discount are left out.
 */
export function applyItemSchemes(rules: SchemeRule[], lines: SchemeLine[]): LineSchemeDiscount[] {
  const eligible = lines.filter((l) => l.eligible && D(l.net).gt(0));
  const candidates: Application[] = [];

  for (const rule of rules) {
    if (rule.scheme_type === 'bill_discount') continue;

    if (rule.scheme_type === 'buy_x_get_y' && rule.get.length) {
      const app = crossItemBenefit(rule, eligible);

      if (app) candidates.push(app);
      continue;
    }

    for (const slices of byItem(eligible.filter((l) => matchesTargets(rule.buy, l)))) {
      const raw = itemBenefit(rule, slices);
      const app = spread(rule, slices, raw);

      // Units are only "free" when the whole value of them was given (no max_discount / line cap cut it).
      if (app && rule.scheme_type === 'buy_x_get_y' && rule.benefit_type === 'free' && app.total.eq(money(raw))) app.free = sameItemFreeUnits(rule, slices);
      if (app) candidates.push(app);
    }
  }

  candidates.sort((a, b) => b.rule.priority - a.rule.priority || b.total.comparedTo(a.total));

  const taken = new Set<number>();
  const out: LineSchemeDiscount[] = [];

  for (const app of candidates) {
    if ([...app.shares.keys()].some((i) => taken.has(i))) continue;

    for (const [index, amount] of app.shares) {
      taken.add(index);
      out.push({
        index,
        amount: money(amount),
        scheme_id: app.rule.id,
        scheme_name: app.rule.scheme_name,
        label: app.rule.scheme_label ?? app.rule.scheme_name,
        free_qty: (app.free?.get(index) ?? ZERO).toString(),
      });
    }
  }

  return out.sort((a, b) => a.index - b.index);
}

export interface BillSchemeResult {
  rule: SchemeRule;
  amount: string;
  /** Line indexes the discount is spread over (the scheme's targets). */
  indexes: number[];
}

/**
 * Best bill_discount scheme. `payable` (amount due before bill discounts) is checked against min_bill_amount;
 * the discount is taken on the matching lines' net value (`nets`, after item schemes).
 */
export function bestBillScheme(rules: SchemeRule[], lines: SchemeLine[], nets: Map<number, Decimal>, payable: Decimal): BillSchemeResult | null {
  let best: BillSchemeResult | null = null;

  for (const rule of rules) {
    if (rule.scheme_type !== 'bill_discount') continue;
    if (rule.min_bill_amount && payable.lt(rule.min_bill_amount)) continue;

    const indexes = lines.filter((l) => matchesTargets(rule.buy, l)).map((l) => l.index);
    const base = indexes.reduce((acc, i) => acc.plus(nets.get(i) ?? 0), ZERO);
    const raw = rule.benefit_type === 'percent_off' ? base.times(rule.benefit_value).div(100) : rule.benefit_type === 'amount_off' ? D(rule.benefit_value) : ZERO;
    const amount = new Decimal(money(cap(raw, rule, base)));

    if (amount.lte(0)) continue;
    if (!best || rule.priority > best.rule.priority || (rule.priority === best.rule.priority && amount.gt(best.amount))) {
      best = { rule, amount: money(amount), indexes };
    }
  }

  return best;
}

/** Coupon value on `base` (net after schemes); null + reason when it does not apply. */
export function couponDiscount(coupon: CouponRule, base: Decimal, payable: Decimal): { amount: string } | { reason: string } {
  if (coupon.min_bill_amount && payable.lt(coupon.min_bill_amount)) return { reason: `needs a bill of at least ₹${money(coupon.min_bill_amount)}` };

  let amount = coupon.discount_type === 'percent' ? base.times(coupon.discount_value).div(100) : D(coupon.discount_value);

  if (coupon.max_discount) amount = Decimal.min(amount, coupon.max_discount);
  amount = Decimal.min(amount, base);

  return amount.gt(0) ? { amount: money(amount) } : { reason: 'gives no discount on this bill' };
}
