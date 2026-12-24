import { D, Decimal } from '../../common/utils/money.util';
import { EinvoiceIssue, EinvoiceItem, EinvoiceParty, EinvoicePayload } from './einvoice.interface';

/** Seller / buyer as stored in the ERP. */
export interface PartySource {
  gstin: string | null;
  legal_name: string | null;
  trade_name?: string | null;
  address1: string | null;
  address2?: string | null;
  city: string | null;
  pin: string | null;
  state_code: string | null;
  phone?: string | null;
  email?: string | null;
}

/** A saved bill / return line (amounts as stored). */
export interface LineSource {
  line_no: number;
  item_name: string;
  hsn: string | null;
  uqc: string | null;
  barcode: string | null;
  batch_no: string | null;
  expiry_date: string | null;
  item_qty: string;
  item_sale_rate: string;
  item_gst_rate: string;
  cess_rate: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  cess_amount: string;
  item_row_total: string;
}

export interface DocumentSource {
  doc_type: 'INV' | 'CRN';
  doc_no: string;
  /** yyyy-mm-dd */
  doc_date: string;
  /** Sale rates include GST (bill setting): unit prices are sent net of GST. */
  price_includes_tax: boolean;
  is_inter_state: boolean;
  place_of_supply: string | null;
  seller: PartySource;
  buyer: PartySource;
  lines: LineSource[];
  other_charges: string;
  round_off: string;
  total_amount: string;
  /** CRN: the original invoice. */
  original?: { doc_no: string; doc_date: string } | null;
  remarks?: string | null;
}

/** Document numbers the IRP accepts: 1-16 characters, first A-Z or 1-9, then A-Z 0-9 / -. */
const DOC_NO = /^[A-Z1-9][A-Z0-9/-]{0,15}$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const r2 = (v: Decimal.Value) => D(v).toDecimalPlaces(2).toNumber();
const r3 = (v: Decimal.Value) => D(v).toDecimalPlaces(3).toNumber();
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const clip = (v: string | null | undefined, max: number) => (v ? v.replace(/\s+/g, ' ').trim().slice(0, max) : undefined);

/**
 * Builds the NIC e-invoice JSON (schema 1.1) for a bill (INV) or a sales return / credit note (CRN) and lists what the IRP
 * would reject. Line values are the saved ones (bill discounts are already spread into the lines), so the IRP's checks hold:
 * AssAmt = TotAmt − Discount, TotItemVal = AssAmt + GST + cess, TotInvVal = Σ TotItemVal + OthChrg + RndOffAmt.
 */
export function buildEinvoicePayload(doc: DocumentSource): { payload: EinvoicePayload; issues: EinvoiceIssue[] } {
  const issues: EinvoiceIssue[] = [];
  const issue = (severity: EinvoiceIssue['severity'], code: string, field: string, message: string) => issues.push({ severity, code, field, message });

  if (!DOC_NO.test(doc.doc_no)) {
    issue(
      'error',
      'DOC_NO_FORMAT',
      'DocDtls.No',
      `Document number "${doc.doc_no}" is not accepted by the IRP: at most 16 characters, starting with A-Z or 1-9, then only A-Z, 0-9, / and - (e.g. INV/26-27/00001). Change the numbering prefix / format in sales settings.`,
    );
  }

  const party = (p: PartySource, who: 'SellerDtls' | 'BuyerDtls'): EinvoiceParty => {
    const label = who === 'SellerDtls' ? 'Seller' : 'Buyer';

    if (!p.gstin || !GSTIN.test(p.gstin)) issue('error', 'GSTIN_INVALID', `${who}.Gstin`, `${label} GSTIN is missing or invalid`);
    if (!p.legal_name || p.legal_name.trim().length < 3) issue('error', 'NAME_REQUIRED', `${who}.LglNm`, `${label} legal name (3-100 characters) is required`);
    if (!p.address1 || p.address1.trim().length < 1) issue('error', 'ADDRESS_REQUIRED', `${who}.Addr1`, `${label} address is required`);
    if (!p.city || p.city.trim().length < 3) issue('error', 'LOCATION_REQUIRED', `${who}.Loc`, `${label} city / location (3-50 characters) is required`);
    if (!p.pin || !/^[1-9][0-9]{5}$/.test(p.pin)) issue('error', 'PIN_INVALID', `${who}.Pin`, `${label} PIN code (6 digits) is missing or invalid`);
    if (!p.state_code || !/^[0-9]{2}$/.test(p.state_code)) issue('error', 'STATE_INVALID', `${who}.Stcd`, `${label} state code is missing`);
    if (p.gstin && p.state_code && p.gstin.slice(0, 2) !== p.state_code && who === 'SellerDtls') {
      issue('error', 'STATE_MISMATCH', `${who}.Stcd`, `Seller state ${p.state_code} does not match GSTIN ${p.gstin}`);
    }

    const phone = p.phone?.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
    const email = p.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email) && p.email.length >= 6 ? p.email : undefined;

    return {
      Gstin: p.gstin ?? '',
      LglNm: clip(p.legal_name, 100) ?? '',
      ...(p.trade_name && { TrdNm: clip(p.trade_name, 100) }),
      Addr1: clip(p.address1, 100) ?? '',
      ...(p.address2 && { Addr2: clip(p.address2, 100) }),
      Loc: clip(p.city, 50) ?? '',
      Pin: Number(p.pin ?? 0),
      Stcd: p.state_code ?? '',
      ...(phone && phone.length >= 6 && phone.length <= 12 && { Ph: phone }),
      ...(email && { Em: email.slice(0, 100) }),
    };
  };

  const seller = party(doc.seller, 'SellerDtls');
  const buyer = party(doc.buyer, 'BuyerDtls');

  if (doc.seller.gstin && doc.buyer.gstin && doc.seller.gstin === doc.buyer.gstin) issue('error', 'SAME_GSTIN', 'BuyerDtls.Gstin', 'Buyer GSTIN cannot be the seller GSTIN');
  if (!doc.lines.length) issue('error', 'NO_LINES', 'ItemList', 'The document has no lines');
  if (doc.lines.length > 1000) issue('error', 'TOO_MANY_LINES', 'ItemList', 'The IRP accepts at most 1000 lines per document');

  const items: EinvoiceItem[] = doc.lines.map((l, i) => {
    const hsn = (l.hsn ?? '').replace(/\D/g, '');
    const qty = D(l.item_qty);
    const taxRate = D(l.item_gst_rate).plus(l.cess_rate);
    // Unit price before GST; the difference to the taxable value is the line's discount (item + bill share).
    const unitPrice = doc.price_includes_tax ? D(l.item_sale_rate).div(D(1).plus(taxRate.div(100))) : D(l.item_sale_rate);
    const totAmt = D(r2(qty.times(unitPrice)));
    const assAmt = D(l.taxable_value);
    const discount = Decimal.max(totAmt.minus(assAmt), 0);

    if (hsn.length < 4 || hsn.length > 8) issue('error', 'HSN_INVALID', `ItemList[${i}].HsnCd`, `Line ${l.line_no} (${l.item_name}): HSN must have 4-8 digits (6+ above ₹5 Cr turnover)`);
    if (qty.lte(0)) issue('error', 'QTY_INVALID', `ItemList[${i}].Qty`, `Line ${l.line_no}: quantity must be positive`);
    if (!l.uqc) issue('warning', 'UQC_MISSING', `ItemList[${i}].Unit`, `Line ${l.line_no} (${l.item_name}): unit has no UQC code; sent as OTH`);

    return {
      SlNo: String(i + 1),
      PrdDesc: clip(l.item_name, 300) ?? 'Item',
      IsServc: hsn.startsWith('99') ? 'Y' : 'N',
      HsnCd: hsn,
      ...(l.barcode && { Barcde: clip(l.barcode, 30) }),
      Qty: r3(qty),
      Unit: (l.uqc ?? 'OTH').toUpperCase().slice(0, 8),
      UnitPrice: r3(unitPrice),
      TotAmt: r2(totAmt.lt(assAmt) ? assAmt : totAmt),
      Discount: r2(discount),
      AssAmt: r2(assAmt),
      GstRt: D(l.item_gst_rate).toNumber(),
      IgstAmt: r2(l.igst_amount),
      CgstAmt: r2(l.cgst_amount),
      SgstAmt: r2(l.sgst_amount),
      CesRt: D(l.cess_rate).toNumber(),
      CesAmt: r2(l.cess_amount),
      CesNonAdvlAmt: 0,
      StateCesRt: 0,
      StateCesAmt: 0,
      StateCesNonAdvlAmt: 0,
      OthChrg: 0,
      TotItemVal: r2(l.item_row_total),
      ...(l.batch_no && { BchDtls: { Nm: clip(l.batch_no, 20)!, ...(l.expiry_date && { ExpDt: ddmmyyyy(l.expiry_date) }) } }),
    };
  });

  const sum = (k: keyof EinvoiceItem) => items.reduce((acc, it) => acc.plus(it[k] as number), D(0));
  const valDtls = {
    AssVal: r2(sum('AssAmt')),
    CgstVal: r2(sum('CgstAmt')),
    SgstVal: r2(sum('SgstAmt')),
    IgstVal: r2(sum('IgstAmt')),
    CesVal: r2(sum('CesAmt')),
    StCesVal: 0,
    Discount: 0,
    OthChrg: r2(doc.other_charges),
    RndOffAmt: r2(doc.round_off),
    TotInvVal: r2(doc.total_amount),
  };
  const computed = sum('TotItemVal').plus(valDtls.OthChrg).plus(valDtls.RndOffAmt);

  if (computed.minus(valDtls.TotInvVal).abs().gt(1)) {
    issue('error', 'TOTAL_MISMATCH', 'ValDtls.TotInvVal', `Invoice total ${valDtls.TotInvVal} differs from the lines (${r2(computed)}) by more than ₹1`);
  }
  if (doc.doc_type === 'CRN' && !doc.original) issue('warning', 'NO_ORIGINAL_INVOICE', 'RefDtls.PrecDocDtls', 'Credit note without the original invoice reference');

  const payload: EinvoicePayload = {
    Version: '1.1',
    TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N', EcmGstin: null, IgstOnIntra: 'N' },
    DocDtls: { Typ: doc.doc_type, No: doc.doc_no, Dt: ddmmyyyy(doc.doc_date) },
    SellerDtls: seller,
    BuyerDtls: { ...buyer, Pos: doc.place_of_supply ?? buyer.Stcd },
    ItemList: items,
    ValDtls: valDtls,
    ...((doc.original || doc.remarks) && {
      RefDtls: {
        ...(doc.remarks && { InvRm: clip(doc.remarks, 100) }),
        ...(doc.original && { PrecDocDtls: [{ InvNo: doc.original.doc_no, InvDt: ddmmyyyy(doc.original.doc_date) }] }),
      },
    }),
  };

  return { payload, issues };
}
