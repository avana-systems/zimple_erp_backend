/** main.central_data_product_pool — common product pool shared by all businesses (SRD 5.11): search and import ready-made items. */
export interface IProductPool {
  id: string;
  product_pool_code: number;
  barcode: string | null;
  product_name: string;
  brand_name: string | null;
  company_name: string | null;
  category_name: string | null;
  unit_name: string | null;
  hsn_code: string | null;
  gst_rate: string;
  mrp: string | null;
  pack_size: string | null;
  description: string | null;
  contributed_by_business_id: string | null;
  is_verified: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export type IProductPoolCreation = Partial<IProductPool>;
