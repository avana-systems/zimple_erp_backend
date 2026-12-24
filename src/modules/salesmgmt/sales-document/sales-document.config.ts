/** The four pre-billing sales documents and how they convert into each other. Bills are made at the POS from any of them. */
export type SalesDocType = 'sales_quotation' | 'sales_order' | 'sales_proforma' | 'sales_delivery_challan';

export interface SalesDocConfig {
  type: SalesDocType;
  label: string;
  /** Header table in salesmgmt. */
  table: string;
  /** Column stem: <stem>_num, <stem>_date. */
  stem: string;
  prefix: string;
  requireCustomer: boolean;
  /** Documents this one can be converted into (as a draft). */
  convertsTo: SalesDocType[];
}

export const SALES_DOC_CONFIG: Record<SalesDocType, SalesDocConfig> = {
  sales_quotation: {
    type: 'sales_quotation',
    label: 'Quotation',
    table: 'sales_quotation_register',
    stem: 'quotation',
    prefix: 'QT',
    requireCustomer: false,
    convertsTo: ['sales_order', 'sales_proforma'],
  },
  sales_order: {
    type: 'sales_order',
    label: 'Sales order',
    table: 'sales_order_register',
    stem: 'order',
    prefix: 'SO',
    requireCustomer: true,
    convertsTo: ['sales_proforma', 'sales_delivery_challan'],
  },
  sales_proforma: {
    type: 'sales_proforma',
    label: 'Proforma invoice',
    table: 'sales_proforma_register',
    stem: 'proforma',
    prefix: 'PF',
    requireCustomer: true,
    convertsTo: ['sales_delivery_challan'],
  },
  sales_delivery_challan: {
    type: 'sales_delivery_challan',
    label: 'Delivery challan',
    table: 'sales_delivery_challan_register',
    stem: 'challan',
    prefix: 'DC',
    requireCustomer: true,
    convertsTo: [],
  },
};

/** Header columns specific to one document type (copied on conversion when the target has them). */
export const SALES_DOC_EXTRA_COLUMNS: Record<SalesDocType, string[]> = {
  sales_quotation: ['valid_until', 'reference_no'],
  sales_order: ['expected_delivery_date', 'customer_po_ref', 'customer_po_date'],
  sales_proforma: ['valid_until', 'advance_request_pct'],
  sales_delivery_challan: ['vehicle_no', 'transporter'],
};
