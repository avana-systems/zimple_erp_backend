/** inventorymgmt.price_tags_printing — log of printed price tags / shelf labels (client PriceTagsPrinting). */
export interface IPriceTagsPrinting {
  business_id: string;
  id: string;
  price_tags_printing_code: number;
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  item_barcode: string | null;
  child_barcode: string;
  item_mrp: string | null;
  item_sale_rate: string | null;
  item_discount_percent: string;
  /** Sale rate after the label discount. */
  item_discount_rate: string | null;
  copies: number;
  /** item_discount_rate × copies. */
  item_row_total: string | null;
  price_tag_printing_date_time: Date;
  created_at: Date;
  created_by: string | null;
}

export type IPriceTagsPrintingCreation = Omit<IPriceTagsPrinting, 'id' | 'created_at' | 'price_tag_printing_date_time'>;

/** What a label printer template needs for one tag. */
export interface PriceTagLabel {
  item_name: string;
  item_print_name: string | null;
  item_size: string | null;
  unit: string | null;
  child_barcode: string;
  item_barcode: string | null;
  item_mrp: string | null;
  item_sale_rate: string | null;
  item_discount_percent: string;
  item_discount_rate: string | null;
  batch_no: string | null;
  expiry_date: string | null;
  copies: number;
}
