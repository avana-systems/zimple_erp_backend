export const ITEM_STRUCTURES = ['simple', 'hybrid_mother', 'hybrid_child', 'club_master', 'bundle'] as const;
export type ItemStructure = (typeof ITEM_STRUCTURES)[number];

export const ITEM_GST_TREATMENTS = ['taxable', 'exempt', 'nil_rated', 'non_gst'] as const;
export type ItemGstTreatment = (typeof ITEM_GST_TREATMENTS)[number];

/**
 * "Item Inventory Tracking Type" on the item screen, derived from the stored flags:
 *   simple    plain quantity                                   (no batch / expiry)
 *   advanced  batch numbers + expiry dates, sold FEFO           (item_is_batch_tracked + item_is_expiry_tracked)
 *   hybrid    bundle of components taken out of stock on sale  (item_structure = 'bundle')
 */
export const ITEM_TRACKING_TYPES = ['simple', 'advanced', 'hybrid'] as const;
export type ItemTrackingType = (typeof ITEM_TRACKING_TYPES)[number];

export function trackingTypeOf(item: Pick<IItemMaster, 'item_structure' | 'item_is_batch_tracked' | 'item_is_expiry_tracked'>): ItemTrackingType {
  if (item.item_structure === 'bundle') return 'hybrid';

  return item.item_is_batch_tracked || item.item_is_expiry_tracked ? 'advanced' : 'simple';
}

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
  /** Unit of item_size ("1 Litre"), separate from the stock unit (Pouch). */
  item_size_unit_id: string | null;
  item_type_id: string;
  item_category_id: string | null;
  item_group_id: string | null;
  item_sub_group_id: string | null;
  item_brand_id: string | null;
  item_hsn_id: string | null;
  item_tax_master_id: string;
  item_case_size: string | null;
  /** Outer pack of item_case_size ("15 Pouches / Box"). */
  item_case_unit_id: string | null;
  /** taxable | exempt | nil_rated | non_gst. */
  item_gst_treatment: ItemGstTreatment;
  item_shelf: string | null;
  /** Price look-up code for loose items and weighing-scale labels ("PLU-14"). */
  item_plu_code: string | null;
  /** Tile on the POS fast-pick panel, under item_quick_pick_group ("Produce", "Loose Grains"...). */
  item_is_quick_pick: boolean;
  item_quick_pick_group: string | null;
  item_quick_pick_sort: number;
  /** Marketing description (e-commerce sync, quotes, POs). */
  item_desc: string | null;
  /** "Ingredients & Preservatives" as printed on the pack (FSSAI). */
  item_ingredients_text: string | null;
  /** Nutrition facts per serving / 100 g, e.g. { "energy_kcal": "900" }. */
  item_nutrition: Record<string, string> | null;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  /** Each unit carries a serial number (SRD 5.31). */
  item_is_serial_tracked: boolean;
  /** simple | hybrid_mother | hybrid_child | club_master (SRD 5.03-5.07) | bundle (the screen's "Hybrid Item"). */
  item_structure: ItemStructure;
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

/** inventorymgmt.item_master_category_link row — a secondary category tree of an item. */
export interface IItemMasterCategoryLink {
  business_id: string;
  id: string;
  item_master_id: string;
  item_category_id: string;
  item_group_id: string | null;
  item_sub_group_id: string | null;
  sort_order: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IItemMasterCategoryLinkCreation = Pick<IItemMasterCategoryLink, 'business_id' | 'item_master_id' | 'item_category_id'> &
  Partial<Pick<IItemMasterCategoryLink, 'item_group_id' | 'item_sub_group_id' | 'sort_order' | 'created_by'>>;

export const ITEM_IMAGE_VIEWS = ['front', 'back', 'side', 'top', 'nutrition', 'lifestyle', 'other'] as const;
export type ItemImageView = (typeof ITEM_IMAGE_VIEWS)[number];

/** inventorymgmt.item_master_image row — a pack shot; the file is in media storage. */
export interface IItemMasterImage {
  business_id: string;
  id: string;
  item_master_id: string;
  image_view: ItemImageView;
  is_primary: boolean;
  sort_order: number;
  storage_key: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  width_px: number | null;
  height_px: number | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IItemMasterImageCreation = Pick<
  IItemMasterImage,
  'business_id' | 'item_master_id' | 'image_view' | 'storage_key' | 'file_name' | 'mime_type' | 'file_size'
> &
  Partial<Pick<IItemMasterImage, 'is_primary' | 'sort_order' | 'width_px' | 'height_px' | 'created_by'>>;

/** inventorymgmt.item_bundle_component row — component_qty of a component in one unit of a bundle. */
export interface IItemBundleComponent {
  business_id: string;
  id: string;
  bundle_item_master_id: string;
  component_item_master_id: string;
  component_qty: string;
  sort_order: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export type IItemBundleComponentCreation = Pick<IItemBundleComponent, 'business_id' | 'bundle_item_master_id' | 'component_item_master_id' | 'component_qty'> &
  Partial<Pick<IItemBundleComponent, 'sort_order' | 'created_by'>>;
