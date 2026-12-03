import { IPurchaseHeader, IPurchaseLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_order_register row (client PurchaseOrderRegister). */
export interface IPurchaseOrderRegister extends IPurchaseHeader {
  purchase_order_register_code: number;
  purchase_order_no: string | null;
  purchase_order_date: string;
  expected_date: string | null;
}

/** purchasemgmt.purchase_order_register_details row (client PurchaseOrderRegisterDetails). */
export interface IPurchaseOrderRegisterDetails extends IPurchaseLine {
  purchase_order_register_id: string;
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
