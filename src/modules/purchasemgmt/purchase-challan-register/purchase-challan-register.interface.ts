import { IPurchaseHeader, IPurchaseLotLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_challan_register row (client PurchaseChallanRegister). */
export interface IPurchaseChallanRegister extends IPurchaseHeader {
  purchase_challan_register_code: number;
  purchase_challan_no: string | null;
  purchase_challan_date: string;
  purchase_order_register_id: string | null;
}

/** purchasemgmt.purchase_challan_register_details row (client PurchaseChallanRegisterDetails). */
export interface IPurchaseChallanRegisterDetails extends IPurchaseLotLine {
  purchase_challan_register_id: string;
  purchase_order_register_details_id: string | null;
}

export const PURCHASE_CHALLAN_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'challan',
  label: 'Purchase challan',
  reg: 'purchase_challan_register',
  doc: 'purchase_challan',
  numberPrefix: 'GRN',
  sourceDocType: 'purchase_challan',
  hasLot: true,
};
