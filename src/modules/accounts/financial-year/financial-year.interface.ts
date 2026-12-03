export enum FinancialYearStatus {
  Open = 'open',
  Closed = 'closed',
}

export enum FinancialPeriodStatus {
  Open = 'open',
  SoftClosed = 'soft_closed',
  Locked = 'locked',
}

/** accounts.financial_year row. Dates are 'YYYY-MM-DD'. */
export interface IFinancialYear {
  business_id: string;
  id: string;
  financial_year_code: number;
  legal_entity_master_id: string;
  fy_label: string;
  start_date: string;
  end_date: string;
  books_begin_date: string;
  status: FinancialYearStatus;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IFinancialYearCreation = Pick<
  IFinancialYear,
  'business_id' | 'financial_year_code' | 'legal_entity_master_id' | 'fy_label' | 'start_date' | 'end_date' | 'books_begin_date'
> &
  Partial<Pick<IFinancialYear, 'status' | 'created_by'>>;

/** accounts.financial_period row — one month of a financial year. */
export interface IFinancialPeriod {
  business_id: string;
  id: string;
  financial_year_id: string;
  period_no: number;
  start_date: string;
  end_date: string;
  status: FinancialPeriodStatus;
  locked_by: string | null;
  locked_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export type IFinancialPeriodCreation = Pick<IFinancialPeriod, 'business_id' | 'financial_year_id' | 'period_no' | 'start_date' | 'end_date'>;

export interface FinancialYearWithPeriods extends IFinancialYear {
  periods: IFinancialPeriod[];
}
