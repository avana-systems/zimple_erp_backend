/** salesmgmt.sales_type row. */
export interface ISalesType {
  business_id: string;
  id: string;
  sales_type_code: number;
  sales_type_name: string;
  sales_type_symbol: string;
  purpose: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ISalesTypeCreation = Pick<ISalesType, 'business_id' | 'sales_type_code' | 'sales_type_name'> &
  Partial<Omit<ISalesType, 'business_id' | 'id' | 'sales_type_code' | 'sales_type_name' | 'version' | 'created_at' | 'updated_at'>>;
