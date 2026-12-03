import { IPurchaseHeader, IPurchaseLotLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_returns_register row (client PurchaseReturnsRegister). */
export interface IPurchaseReturnsRegister extends IPurchaseHeader {
  purchase_returns_register_code: number;
  purchase_returns_no: string | null;
  purchase_returns_date: string;
  purchase_invoice_register_id: string | null;
}

/** purchasemgmt.purchase_returns_register_details row (client PurchaseReturnsRegisterDetails). */
export interface IPurchaseReturnsRegisterDetails extends IPurchaseLotLine {
  purchase_returns_register_id: string;
  purchase_invoice_register_details_id: string | null;
}

export const PURCHASE_RETURNS_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'return',
  label: 'Purchase return',
  reg: 'purchase_returns_register',
  doc: 'purchase_returns',
  numberPrefix: 'PR',
  sourceDocType: 'purchase_return',
  hasLot: true,
};
