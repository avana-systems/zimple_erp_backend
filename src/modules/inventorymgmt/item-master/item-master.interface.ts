/** inventorymgmt.item_master row (client ItemMaster). Prices live on child-barcode lots. */
export interface IItemMaster {
  business_id: string;
  id: string;
  item_master_code: number;
  item_name: string;
  item_print_name: string | null;
  item_alias: string | null;
  item_master_product_code: string | null;
  item_unit_id: string;
  item_size: string | null;
  item_type_id: string;
  item_category_id: string | null;
  item_group_id: string | null;
  item_sub_group_id: string | null;
  item_brand_id: string | null;
  item_hsn_id: string | null;
  item_tax_master_id: string;
  item_case_size: string | null;
  item_shelf: string | null;
  item_desc: string | null;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  /** Each unit carries a serial number (SRD 5.31). */
  item_is_serial_tracked: boolean;
  /** simple | hybrid_mother | hybrid_child | club_master (SRD 5.03-5.07). */
  item_structure: string;
  parent_item_master_id: string | null;
  variant_attributes: Record<string, string> | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemMasterCreation = Pick<IItemMaster, 'business_id' | 'item_master_code' | 'item_name' | 'item_unit_id' | 'item_type_id' | 'item_tax_master_id'> &
  Partial<Omit<IItemMaster, 'business_id' | 'id' | 'version' | 'created_at' | 'updated_at'>>;

/** inventorymgmt.item_barcode row (client ItemBarcode). */
export interface IItemBarcode {
  business_id: string;
  id: string;
  item_barcode_code: number;
  item_master_id: string;
  item_barcode: string;
  is_primary: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IItemBarcodeCreation = Pick<IItemBarcode, 'business_id' | 'item_barcode_code' | 'item_master_id' | 'item_barcode'> &
  Partial<Pick<IItemBarcode, 'is_primary' | 'created_by'>>;

/** inventorymgmt.item_master_ingredient row. */
export interface IItemMasterIngredient {
  business_id: string;
  item_master_id: string;
  item_ingredients_master_id: string;
  sort_order: number;
  content_pct: string | null;
}

/** Result of scanning a code at the counter or in a purchase bill. */
export interface ItemLookupResult {
  match: 'item_barcode' | 'child_barcode' | 'product_code';
  item: IItemMaster;
  /** Set when a child barcode (lot) was scanned. */
  lot: {
    item_child_barcode_id: string;
    item_child_barcode: string;
    item_child_purchase_rate: string;
    item_child_mrp: string | null;
    item_child_sales_rate: string | null;
    batch_no: string | null;
    expiry_date: string | null;
  } | null;
}
