/** inventorymgmt.stock_manipulation_type row. */
export interface IStockManipulationType {
  business_id: string;
  id: string;
  stock_manipulation_type_code: number;
  stock_manipulation_type: string;
  stock_manipulation_operator: string;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IStockManipulationTypeCreation = Pick<IStockManipulationType, 'business_id' | 'stock_manipulation_type_code' | 'stock_manipulation_type'> &
  Partial<Omit<IStockManipulationType, 'business_id' | 'id' | 'stock_manipulation_type_code' | 'stock_manipulation_type' | 'version' | 'created_at' | 'updated_at'>>;
