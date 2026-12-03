import { IPurchaseHeader, IPurchaseLotLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_challan_return_register row (client PurchaseChallanReturnRegister). */
export interface IPurchaseChallanReturnRegister extends IPurchaseHeader {
  purchase_challan_return_register_code: number;
  purchase_challan_return_no: string | null;
  purchase_challan_return_date: string;
  purchase_challan_register_id: string | null;
}

/** purchasemgmt.purchase_challan_return_register_details row (client PurchaseChallanReturnRegisterDetails). */
export interface IPurchaseChallanReturnRegisterDetails extends IPurchaseLotLine {
  purchase_challan_return_register_id: string;
  purchase_challan_register_details_id: string | null;
}

export const PURCHASE_CHALLAN_RETURN_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'challan_return',
  label: 'Receipt note return',
  reg: 'purchase_challan_return_register',
  doc: 'purchase_challan_return',
  numberPrefix: 'GRR',
  sourceDocType: 'purchase_challan_return',
  hasLot: true,
};
