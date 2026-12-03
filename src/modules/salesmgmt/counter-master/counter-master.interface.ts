/** salesmgmt.counter_master row. */
export interface ICounterMaster {
  business_id: string;
  id: string;
  counter_master_code: number;
  counter_name: string;
  location_master_id: string;
  counter_device_id: string | null;
  receipt_printer: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ICounterMasterCreation = Pick<ICounterMaster, 'business_id' | 'counter_master_code' | 'counter_name'> &
  Partial<Omit<ICounterMaster, 'business_id' | 'id' | 'counter_master_code' | 'counter_name' | 'version' | 'created_at' | 'updated_at'>>;
