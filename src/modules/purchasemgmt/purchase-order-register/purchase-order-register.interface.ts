import { PricedTier } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { IPurchaseHeader, IPurchaseLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_order_register row (client PurchaseOrderRegister). */
export interface IPurchaseOrderRegister extends IPurchaseHeader {
  purchase_order_register_code: number;
  purchase_order_no: string | null;
  purchase_order_date: string;
  expected_date: string | null;
  payment_terms_days: number | null;
  payment_terms: string | null;
}

/** purchasemgmt.purchase_order_register_details row (client PurchaseOrderRegisterDetails). */
export interface IPurchaseOrderRegisterDetails extends IPurchaseLine {
  purchase_order_register_id: string;
  /** Planned selling tiers, applied to the item when stock against the order is received. */
  sale_price_tiers: PricedTier[] | null;
  sale_price_tiers_applied_at: Date | null;
}

export const PURCHASE_ORDER_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'order',
  label: 'Purchase order',
  reg: 'purchase_order_register',
  doc: 'purchase_order',
  numberPrefix: 'PO',
  sourceDocType: null,
  hasLot: false,
};
