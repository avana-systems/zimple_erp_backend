/** inventorymgmt.item_tax_master row. */
export interface IItemTaxMaster {
  business_id: string;
  id: string;
  item_tax_master_code: number;
  item_tax_name: string;
  item_tax_symbol: string;
  item_tax_rate: string;
  item_cess_rate: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemTaxMasterCreation = Pick<IItemTaxMaster, 'business_id' | 'item_tax_master_code' | 'item_tax_name'> &
  Partial<Omit<IItemTaxMaster, 'business_id' | 'id' | 'item_tax_master_code' | 'item_tax_name' | 'version' | 'created_at' | 'updated_at'>>;
