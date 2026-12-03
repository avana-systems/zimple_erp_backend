/** Movement kinds allowed by stock_ledger_movement_type_check. */
export type StockMovementType =
  | 'opening'
  | 'purchase_receipt'
  | 'purchase_return'
  | 'adjustment_in'
  | 'adjustment_out'
  | 'stock_take_in'
  | 'stock_take_out'
  | 'challan_return'
  | 'sale'
  | 'sales_return'
  | 'delivery_out'
  | 'transfer_out'
  | 'transfer_in'
  | 'production_in'
  | 'production_out'
  | 'consumption'
  | 'wastage'
  | 'theft'
  | 'material_issue'
  | 'material_receipt'
  | 'quarantine_out'
  | 'quarantine_in'
  | 'reversal';

/** Documents that move stock (stock_ledger.source_doc_type). */
export type StockSourceDocType =
  | 'opening_stock'
  | 'stock_manipulation'
  | 'physical_stock_taking'
  | 'purchase_challan'
  | 'purchase_invoice'
  | 'purchase_return'
  | 'purchase_challan_return'
  | 'sales_register'
  | 'sales_return'
  | 'sales_delivery_challan'
  | 'stock_transfer'
  | 'production_voucher'
  | 'stock_voucher'
  | 'stock_quarantine';

export type NegativeStockPolicy = 'block' | 'warn' | 'allow';

/** inventorymgmt.item_child_barcode — a price lot of an item. */
export interface IItemChildBarcode {
  business_id: string;
  id: string;
  item_child_barcode: string;
  item_master_id: string;
  item_child_purchase_rate: string;
  item_child_mrp: string | null;
  item_child_sales_rate: string | null;
  batch_no: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  accounts_master_id: string | null;
  is_consignment: boolean;
  source_doc_type: string;
  source_doc_id: string | null;
  created_at: Date;
  created_by: string | null;
}

/** inventorymgmt.stock_register — on-hand quantity per lot and location. */
export interface IStockRegister {
  business_id: string;
  id: string;
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  item_qty: string;
  item_pur_rate: string;
  item_mrp: string | null;
  item_sale_rate: string | null;
  last_movement_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/** inventorymgmt.stock_ledger — append-only movement journal. */
export interface IStockLedger {
  business_id: string;
  id: string;
  posted_at: Date;
  movement_date: string;
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id: string;
  qty: string;
  unit_cost: string;
  value: string;
  balance_qty: string;
  movement_type: StockMovementType;
  source_doc_type: StockSourceDocType;
  source_doc_id: string;
  source_line_id: string | null;
  reverses_id: string | null;
  created_by: string | null;
}

/** What a receipt needs to find or create its lot. */
export interface LotSpec {
  item_child_purchase_rate: string;
  item_child_mrp?: string | null;
  item_child_sales_rate?: string | null;
  batch_no?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  accounts_master_id?: string | null;
  /** Consignment stock stays the supplier's until sold (SRD 5.35). */
  is_consignment?: boolean;
}

/** One line to post. Give an existing lot (issues, returns) or a lot spec (receipts). */
export interface StockMovementInput {
  location_master_id: string;
  item_master_id: string;
  item_child_barcode_id?: string | null;
  lot?: LotSpec;
  /** Signed: positive in, negative out. */
  qty: string;
  movement_type: Exclude<StockMovementType, 'reversal'>;
  source_line_id?: string | null;
  /** Serial numbers moved (required for serial-tracked items; count = |qty|). */
  serial_numbers?: string[];
}

export interface StockPostingContext {
  businessId: string;
  actorId: string;
  /** 'YYYY-MM-DD' business date of the movement. */
  movementDate: string;
  sourceDocType: StockSourceDocType;
  sourceDocId: string;
  /** Skip the negative-stock block (offline bills synced under offline_stock_policy = allow_and_flag). */
  allowNegative?: boolean;
}

export interface PostedMovement {
  source_line_id: string | null;
  item_master_id: string;
  /** Null when the item type is not stock tracked (services). */
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  qty: string;
  balance_qty: string | null;
}

export interface StockWarning {
  code: 'NEGATIVE_STOCK';
  item_master_id: string;
  item_child_barcode_id: string;
  location_master_id: string;
  balance_qty: string;
}

export interface StockPostingResult {
  movements: PostedMovement[];
  warnings: StockWarning[];
}

/** A slice of a quantity picked from one lot (FEFO / FIFO allocation). */
export interface LotAllocation {
  item_child_barcode_id: string;
  item_child_barcode: string;
  qty: string;
  item_child_purchase_rate: string;
  item_child_mrp: string | null;
  item_child_sales_rate: string | null;
  expiry_date: string | null;
}
