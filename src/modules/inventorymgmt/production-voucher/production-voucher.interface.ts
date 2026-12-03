/** inventorymgmt.item_bom — bill of materials for producing a finished item. */
export interface IItemBom {
  business_id: string;
  id: string;
  item_bom_code: number;
  finished_item_master_id: string;
  bom_name: string;
  output_qty: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IItemBomCreation = Partial<IItemBom> & Pick<IItemBom, 'business_id'>;

/** inventorymgmt.item_bom_details — components per output_qty of the finished item. */
export interface IItemBomDetails {
  business_id: string;
  id: string;
  item_bom_id: string;
  line_no: number;
  component_item_master_id: string;
  component_qty: string;
  wastage_pct: string;
  created_at: Date;
  updated_at: Date;
}

export type IItemBomDetailsCreation = Partial<IItemBomDetails> & Pick<IItemBomDetails, 'business_id'>;

/** inventorymgmt.production_voucher — consumes components and produces a finished lot (SRD 5.24). */
export interface IProductionVoucher {
  business_id: string;
  id: string;
  production_voucher_code: number;
  voucher_no: string;
  voucher_date: string;
  location_master_id: string;
  financial_year_id: string;
  financial_year: string;
  item_bom_id: string | null;
  finished_item_master_id: string;
  produced_qty: string;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_mrp: string | null;
  item_sale_rate: string | null;
  batch_no: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  total_component_cost: string;
  extra_cost: string;
  unit_cost: string | null;
  remarks: string | null;
  status: string;
  posted_at: Date | null;
  posted_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancel_reason: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IProductionVoucherCreation = Partial<IProductionVoucher> & Pick<IProductionVoucher, 'business_id'>;

/** inventorymgmt.production_voucher_details — components consumed. */
export interface IProductionVoucherDetails {
  business_id: string;
  id: string;
  production_voucher_id: string;
  line_no: number;
  item_master_id: string;
  item_child_barcode_id: string | null;
  item_qty: string;
  consumed_value: string;
  created_at: Date;
  updated_at: Date;
}

export type IProductionVoucherDetailsCreation = Partial<IProductionVoucherDetails> & Pick<IProductionVoucherDetails, 'business_id'>;
