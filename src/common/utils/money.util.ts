import Decimal from 'decimal.js';

/** Exact decimal arithmetic for money, rates and quantities (SRD §1.3: money never uses floats). */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type Num = Decimal.Value | null | undefined;

export const D = (v: Num): Decimal => new Decimal(v === null || v === undefined || v === '' ? 0 : v);

/** Rounded to 2 decimals, as the string stored in numeric(18,2) columns. */
export const money = (v: Num): string => D(v).toDecimalPlaces(2).toFixed(2);

/** Rounded to 3 decimals for numeric(18,3) quantities. */
export const qty = (v: Num): string => D(v).toDecimalPlaces(3).toFixed(3);

/** Rounded to 4 decimals for numeric(18,4) rates. */
export const rate4 = (v: Num): string => D(v).toDecimalPlaces(4).toFixed(4);

export { Decimal };
