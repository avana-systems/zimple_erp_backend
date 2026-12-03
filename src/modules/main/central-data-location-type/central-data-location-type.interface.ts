/** main.central_data_location_type row — starter location type copied into each new business. */
export interface ICentralDataLocationType {
  id: string;
  location_type_code: number;
  location_type_name: string;
  purpose: string | null;
  is_sale_permitted: boolean;
  is_purchase_permitted: boolean;
  is_stock_permitted: boolean;
  is_production_permitted: boolean;
  employee_limit: number | null;
  is_active: boolean;
  created_at: Date;
}
