import { IPurchaseHeader, IPurchaseLotLine, PurchaseDocConfig } from '../purchase-document/purchase-document.interface';

/** purchasemgmt.purchase_invoice_register row (client PurchaseInvoiceRegister). */
export interface IPurchaseInvoiceRegister extends IPurchaseHeader {
  purchase_invoice_register_code: number;
  purchase_invoice_no: string | null;
  purchase_invoice_date: string;
  purchase_order_register_id: string | null;
  purchase_challan_register_id: string | null;
  due_date: string | null;
}

/** purchasemgmt.purchase_invoice_register_details row (client PurchaseInvoiceRegisterDetails). */
export interface IPurchaseInvoiceRegisterDetails extends IPurchaseLotLine {
  purchase_invoice_register_id: string;
  purchase_challan_register_details_id: string | null;
}

export const PURCHASE_INVOICE_REGISTER_CONFIG: PurchaseDocConfig = {
  kind: 'invoice',
  label: 'Purchase invoice',
  reg: 'purchase_invoice_register',
  doc: 'purchase_invoice',
  numberPrefix: 'PI',
  sourceDocType: 'purchase_invoice',
  hasLot: true,
};
