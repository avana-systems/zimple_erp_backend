/** inventorymgmt.bin_location row. */
export interface IBinLocation {
  business_id: string;
  id: string;
  bin_location_code: number;
  bin_code: string;
  location_master_id: string;
  zone: string | null;
  aisle: string | null;
  rack: string | null;
  shelf: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IBinLocationCreation = Pick<IBinLocation, 'business_id' | 'bin_location_code' | 'bin_code'> &
  Partial<Omit<IBinLocation, 'business_id' | 'id' | 'bin_location_code' | 'bin_code' | 'version' | 'created_at' | 'updated_at'>>;
