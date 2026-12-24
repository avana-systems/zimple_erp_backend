/** Documents that get an IRN: a B2B sales bill (INV) and a sales return against it, which is the GST credit note (CRN). */
export const EINVOICE_DOC_TYPES = ['sales_register', 'sales_return'] as const;
export type EinvoiceDocType = (typeof EINVOICE_DOC_TYPES)[number];

export const EINVOICE_STATUSES = ['not_applicable', 'pending', 'generated', 'failed', 'cancelled'] as const;
export type EinvoiceStatus = (typeof EINVOICE_STATUSES)[number];

/** IRP cancellation reasons (CnlRsn). */
export const IRN_CANCEL_REASONS = { duplicate: '1', data_entry_mistake: '2', order_cancelled: '3', others: '4' } as const;
export type IrnCancelReason = keyof typeof IRN_CANCEL_REASONS;

/** NIC e-invoice JSON, schema version 1.1 (the fields this ERP fills). */
export interface EinvoicePayload {
  Version: '1.1';
  TranDtls: { TaxSch: 'GST'; SupTyp: 'B2B' | 'SEZWP' | 'SEZWOP' | 'EXPWP' | 'EXPWOP' | 'DEXP'; RegRev: 'Y' | 'N'; EcmGstin: string | null; IgstOnIntra: 'Y' | 'N' };
  DocDtls: { Typ: 'INV' | 'CRN' | 'DBN'; No: string; Dt: string };
  SellerDtls: EinvoiceParty;
  BuyerDtls: EinvoiceParty & { Pos: string };
  ItemList: EinvoiceItem[];
  ValDtls: {
    AssVal: number;
    CgstVal: number;
    SgstVal: number;
    IgstVal: number;
    CesVal: number;
    StCesVal: number;
    Discount: number;
    OthChrg: number;
    RndOffAmt: number;
    TotInvVal: number;
  };
  RefDtls?: { InvRm?: string; PrecDocDtls?: { InvNo: string; InvDt: string; OthRefNo?: string }[] };
}

export interface EinvoiceParty {
  Gstin: string;
  LglNm: string;
  TrdNm?: string;
  Addr1: string;
  Addr2?: string;
  Loc: string;
  Pin: number;
  Stcd: string;
  Ph?: string;
  Em?: string;
}

export interface EinvoiceItem {
  SlNo: string;
  PrdDesc: string;
  IsServc: 'Y' | 'N';
  HsnCd: string;
  Barcde?: string;
  Qty: number;
  Unit: string;
  UnitPrice: number;
  TotAmt: number;
  Discount: number;
  AssAmt: number;
  GstRt: number;
  IgstAmt: number;
  CgstAmt: number;
  SgstAmt: number;
  CesRt: number;
  CesAmt: number;
  CesNonAdvlAmt: number;
  StateCesRt: number;
  StateCesAmt: number;
  StateCesNonAdvlAmt: number;
  OthChrg: number;
  TotItemVal: number;
  BchDtls?: { Nm: string; ExpDt?: string };
}

/** A problem that stops (error) or may stop (warning) the IRP from accepting the document. */
export interface EinvoiceIssue {
  severity: 'error' | 'warning';
  code: string;
  field: string;
  message: string;
}

/** What the IRP returns for a generated IRN (and the dry-run simulates). */
export interface IrnResult {
  Irn: string;
  AckNo: string;
  /** "yyyy-MM-dd HH:mm:ss" IST. */
  AckDt: string;
  SignedInvoice?: string;
  SignedQRCode: string;
  EwbNo?: string | null;
  EwbDt?: string | null;
  EwbValidTill?: string | null;
}

export interface IrnCancelResult {
  Irn: string;
  CancelDate: string;
}

/** The GSTIN's portal login (decrypted only in memory). */
export interface EinvoiceCredentials {
  gstin: string;
  username: string;
  password: string;
}

/** Error from the IRP, with its codes (e.g. 2150 = duplicate IRN). */
export class IrpError extends Error {
  constructor(
    message: string,
    readonly codes: string[],
    readonly response: unknown,
    /** Set for a duplicate IRN: the IRN the IRP already has for this document. */
    readonly existing?: { Irn: string; AckNo: string; AckDt: string },
  ) {
    super(message);
  }
}

/** A way of talking to the IRP. "nic" = NIC API (direct or a NIC-compatible GSP); "dry_run" = simulate. */
export interface EinvoiceProvider {
  readonly name: string;
  authenticate(c: EinvoiceCredentials): Promise<{ expiresAt: string }>;
  generate(c: EinvoiceCredentials, payload: EinvoicePayload): Promise<IrnResult>;
  cancel(c: EinvoiceCredentials, irn: string, reason: string, remark: string): Promise<IrnCancelResult>;
  /** The IRN already registered for a document (after a duplicate-IRN error). */
  byDocument(c: EinvoiceCredentials, docType: 'INV' | 'CRN' | 'DBN', docNo: string, docDate: string): Promise<IrnResult>;
}

export const EINVOICE_PROVIDER = Symbol('EINVOICE_PROVIDER');
