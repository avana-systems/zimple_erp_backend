/** salesmgmt.sales_return_type row. */
export interface ISalesReturnType {
  business_id: string;
  id: string;
  sales_return_type_code: number;
  sales_return_type_name: string;
  sales_return_type_symbol: string;
  purpose: string | null;
  restock_default: boolean | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ISalesReturnTypeCreation = Pick<ISalesReturnType, 'business_id' | 'sales_return_type_code' | 'sales_return_type_name'> &
  Partial<Omit<ISalesReturnType, 'business_id' | 'id' | 'sales_return_type_code' | 'sales_return_type_name' | 'version' | 'created_at' | 'updated_at'>>;
