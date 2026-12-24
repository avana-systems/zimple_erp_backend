import { D } from '../../../common/utils/money.util';

export type StockStatus = 'out' | 'low' | 'ok';

/** "45 Ltr (Low)": out at or below zero, low at or below the location's reorder minimum, else ok. */
export function stockStatus(stock: string | number, reorderMin: string | null | undefined): StockStatus {
  if (D(stock).lte(0)) return 'out';
  if (reorderMin !== null && reorderMin !== undefined && D(stock).lte(reorderMin)) return 'low';

  return 'ok';
}
