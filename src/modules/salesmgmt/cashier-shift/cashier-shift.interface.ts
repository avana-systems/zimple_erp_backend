/** salesmgmt.cashier_shift — a till session on a counter: opening float, cash movements, closing count (SRD 3.21). */
export interface ICashierShift {
  business_id: string;
  id: string;
  cashier_shift_code: number;
  location_master_id: string;
  counter_master_id: string;
  employee_master_id: string | null;
  business_date: string;
  opened_at: Date;
  opened_by: string;
  opening_float: string;
  status: string;
  closed_at: Date | null;
  closed_by: string | null;
  expected_cash: string | null;
  counted_cash: string | null;
  cash_difference: string | null;
  closing_notes: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type ICashierShiftCreation = Partial<ICashierShift> & Pick<ICashierShift, 'business_id'>;

/** salesmgmt.cash_drawer_movement — cash in / out / no-sale drawer opens during a shift. */
export interface ICashDrawerMovement {
  business_id: string;
  id: string;
  cashier_shift_id: string;
  movement_type: string;
  amount: string;
  reason: string | null;
  created_at: Date;
  created_by: string | null;
}

export type ICashDrawerMovementCreation = Partial<ICashDrawerMovement> & Pick<ICashDrawerMovement, 'business_id'>;

/** salesmgmt.cashier_shift_tender — expected vs declared amount per payment mode at shift close (SRD 3.17). */
export interface ICashierShiftTender {
  business_id: string;
  id: string;
  cashier_shift_id: string;
  mode_of_payment_id: string;
  expected_amount: string;
  declared_amount: string;
  difference_amount: string;
  remarks: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ICashierShiftTenderCreation = Partial<ICashierShiftTender> & Pick<ICashierShiftTender, 'business_id'>;
