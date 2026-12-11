import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { GSTR2B_PROVIDER, Gstr2bProvider } from '../../external-lookup/external-lookup.interface';
import { ItcStatus } from './purchase-invoice-register.interface';

/** What the match needs of an invoice line. */
export interface MatchLine {
  item_master_id: string;
  item_child_qty: string;
  taxable_value: string;
}

export type MatchMode = 'three_way' | 'two_way_po' | 'two_way_grn' | 'not_linked';
export type MatchLineStatus = 'matched' | 'qty_mismatch' | 'rate_mismatch' | 'not_invoiced' | 'not_in_reference';

export interface MatchItem {
  item_master_id: string;
  item_name: string | null;
  ordered_qty: string | null;
  received_qty: string | null;
  invoiced_qty: string;
  /** Net rate (taxable / qty) the invoice is checked against: PO rate, else GRN rate. */
  reference_rate: string | null;
  invoice_rate: string | null;
  rate_variance_pct: string | null;
  expected_value: string;
  invoiced_value: string;
  variance_value: string;
  status: MatchLineStatus;
}

export interface ThreeWayMatchResult {
  mode: MatchMode;
  purchase_order_register_id: string | null;
  purchase_challan_register_id: string | null;
  tolerance_pct: string;
  /** 100 × (1 − Σ|invoiced − expected| / Σ expected), floored at 0 ("98.4% Variance Match"). */
  match_pct: string | null;
  passed: boolean | null;
  items: MatchItem[];
}

type Agg = { qty: Decimal; taxable: Decimal };

const DEFAULT_TOLERANCE_PCT = '2';

/**
 * Purchase invoice checks shown on the entry screen:
 *  - 3-way match: invoice vs purchase order (rates, ordered qty) vs GRN / challan (received qty).
 *  - GSTR-2B ITC match through a GST Suvidha Provider, or set by hand.
 */
@Injectable()
export class PurchaseMatchService {
  constructor(
    private readonly sequelize: Sequelize,
    @Inject(GSTR2B_PROVIDER) private readonly gstr2b: Gstr2bProvider,
  ) {}

  /** Which GST Suvidha Provider serves GSTR-2B, and whether one is connected (screen header "GSTR-2B Sync"). */
  get gstr2bProvider() {
    return { provider: this.gstr2b.name, configured: this.gstr2b.configured };
  }

  /**
   * Compares invoice lines (by item) with the linked PO and GRN.
   *  - With a GRN, the expected quantity is what was received; every GRN item must be billed.
   *  - With only a PO, part-billing is normal: the invoice may bill up to the ordered quantity.
   *  - Expected value = expected qty × reference rate (PO net rate, else GRN net rate).
   */
  async threeWay(
    businessId: string,
    orderId: string | null,
    challanId: string | null,
    invoiceLines: MatchLine[],
    tolerancePct: string = DEFAULT_TOLERANCE_PCT,
    transaction?: Transaction,
  ): Promise<ThreeWayMatchResult> {
    const mode: MatchMode = orderId && challanId ? 'three_way' : challanId ? 'two_way_grn' : orderId ? 'two_way_po' : 'not_linked';
    const tolerance = D(tolerancePct);

    if (mode === 'not_linked') {
      return { mode, purchase_order_register_id: null, purchase_challan_register_id: null, tolerance_pct: tolerance.toFixed(2), match_pct: null, passed: null, items: [] };
    }

    const [ordered, received] = await Promise.all([
      orderId ? this.aggregate(businessId, 'purchase_order_register', orderId, transaction) : Promise.resolve(null),
      challanId ? this.aggregate(businessId, 'purchase_challan_register', challanId, transaction) : Promise.resolve(null),
    ]);
    const invoiced = new Map<string, Agg>();

    for (const line of invoiceLines) {
      const agg = invoiced.get(line.item_master_id) ?? { qty: new Decimal(0), taxable: new Decimal(0) };

      invoiced.set(line.item_master_id, { qty: agg.qty.plus(line.item_child_qty), taxable: agg.taxable.plus(line.taxable_value) });
    }

    const itemIds = new Set<string>([...invoiced.keys(), ...(received?.keys() ?? [])]);
    const names = await this.itemNames(businessId, [...itemIds, ...(ordered?.keys() ?? [])], transaction);
    const items: MatchItem[] = [];
    let expectedTotal = new Decimal(0);
    let varianceTotal = new Decimal(0);
    let blocking = false;

    for (const itemId of itemIds) {
      const inv = invoiced.get(itemId);
      const po = ordered?.get(itemId);
      const grn = received?.get(itemId);
      const ref = po ?? grn;
      const refRate = ref && !ref.qty.isZero() ? ref.taxable.div(ref.qty) : null;
      const invQty = inv?.qty ?? new Decimal(0);
      const invValue = inv?.taxable ?? new Decimal(0);
      const invRate = inv && !inv.qty.isZero() ? inv.taxable.div(inv.qty) : null;
      let status: MatchLineStatus;
      let expectedQty: Decimal;

      if (!ref) {
        status = 'not_in_reference';
        expectedQty = new Decimal(0);
      } else if (received) {
        expectedQty = grn?.qty ?? new Decimal(0);
        status = !inv ? 'not_invoiced' : !grn ? 'not_in_reference' : invQty.eq(expectedQty) ? 'matched' : 'qty_mismatch';
      } else {
        // PO only: billing less than ordered is fine; billing more is not.
        expectedQty = Decimal.min(invQty, po!.qty);
        status = invQty.gt(po!.qty) ? 'qty_mismatch' : 'matched';
      }

      const rateVariance = refRate && invRate && !refRate.isZero() ? invRate.minus(refRate).abs().div(refRate).times(100) : null;

      if (status === 'matched' && rateVariance && rateVariance.gt(tolerance)) status = 'rate_mismatch';
      if (status === 'not_invoiced' || status === 'not_in_reference') blocking = true;

      const expectedValue = refRate ? expectedQty.times(refRate) : new Decimal(0);
      const variance = invValue.minus(expectedValue).abs();

      expectedTotal = expectedTotal.plus(expectedValue);
      varianceTotal = varianceTotal.plus(variance);
      items.push({
        item_master_id: itemId,
        item_name: names.get(itemId) ?? null,
        ordered_qty: po ? po.qty.toFixed(3) : null,
        received_qty: grn ? grn.qty.toFixed(3) : received ? '0.000' : null,
        invoiced_qty: invQty.toFixed(3),
        reference_rate: refRate ? refRate.toFixed(4) : null,
        invoice_rate: invRate ? invRate.toFixed(4) : null,
        rate_variance_pct: rateVariance ? rateVariance.toFixed(2) : null,
        expected_value: money(expectedValue),
        invoiced_value: money(invValue),
        variance_value: money(variance),
        status,
      });
    }

    const matchPct = expectedTotal.isZero()
      ? varianceTotal.isZero() ? new Decimal(100) : new Decimal(0)
      : Decimal.max(0, new Decimal(100).minus(varianceTotal.div(expectedTotal).times(100)));

    return {
      mode,
      purchase_order_register_id: orderId,
      purchase_challan_register_id: challanId,
      tolerance_pct: tolerance.toFixed(2),
      match_pct: matchPct.toFixed(2),
      passed: !blocking && matchPct.gte(new Decimal(100).minus(tolerance)),
      items,
    };
  }

  /** 3-way match of a saved invoice. */
  async threeWayForInvoice(businessId: string, invoiceId: string, tolerancePct?: string, transaction?: Transaction) {
    const header = await this.invoice(businessId, invoiceId, transaction);
    const lines = await this.sequelize.query<MatchLine>(
      `SELECT item_master_id, item_child_qty, taxable_value FROM purchasemgmt.purchase_invoice_register_details
        WHERE business_id = $1 AND purchase_invoice_register_id = $2`,
      { bind: [businessId, invoiceId], type: QueryTypes.SELECT, transaction },
    );

    return this.threeWay(businessId, header.purchase_order_register_id, header.purchase_challan_register_id, lines, tolerancePct, transaction);
  }

  /**
   * "Live GSTR-2B Sync" for one bill: looks the supplier's invoice up in the location GSTIN's GSTR-2B and compares
   * taxable value and tax heads (₹1 tolerance per head). Without a connected provider nothing changes and
   * configured: false is returned, so the UI can offer manual reconciliation.
   */
  async checkItc(auth: BusinessAuthUser, invoiceId: string) {
    const header = await this.invoice(auth.businessId, invoiceId);

    if (header.status !== 'posted') {
      throw new ConflictException({ message: 'Only posted bills are reconciled with GSTR-2B', details: { code: 'INVALID_DOCUMENT_STATUS' } });
    }
    if (!header.supplier_gstin) {
      return this.setItc(auth, invoiceId, 'not_applicable', 'Supplier has no GSTIN', { configured: this.gstr2b.configured, provider: this.gstr2b.name });
    }
    if (!header.recipient_gstin) {
      return this.setItc(auth, invoiceId, 'not_applicable', 'Receiving location has no GST registration', { configured: this.gstr2b.configured, provider: this.gstr2b.name });
    }
    if (!this.gstr2b.configured) {
      return { configured: false, provider: this.gstr2b.name, itc_status: header.itc_status, itc_checked_at: header.itc_checked_at, itc_remarks: header.itc_remarks, gstr2b: null };
    }

    const found = await this.gstr2b.findInvoice(header.recipient_gstin, header.supplier_gstin, header.purchase_invoice_no ?? '', header.purchase_invoice_date);

    if (!found) return this.setItc(auth, invoiceId, 'not_in_2b', 'Bill not found in GSTR-2B yet', { configured: true, provider: this.gstr2b.name, gstr2b: null });

    const differences: string[] = [];

    for (const [label, ours, theirs] of [
      ['Taxable value', header.taxable_amount, found.taxable_value],
      ['IGST', header.igst_amount, found.igst_amount],
      ['CGST', header.cgst_amount, found.cgst_amount],
      ['SGST', header.sgst_amount, found.sgst_amount],
      ['Cess', header.cess_amount, found.cess_amount],
    ] as const) {
      const diff = D(ours).minus(theirs);

      if (diff.abs().gte(1)) differences.push(`${label} differs by ₹${money(diff.abs())} (bill ₹${money(ours)}, 2B ₹${money(theirs)})`);
    }
    if (!found.itc_available) differences.push('Supplier reported ITC as not available');

    return this.setItc(auth, invoiceId, differences.length ? 'mismatch' : 'matched', differences.join('; ') || null, {
      configured: true,
      provider: this.gstr2b.name,
      gstr2b: found,
    });
  }

  /** Manual reconciliation (e.g. against a downloaded GSTR-2B). */
  async setItcStatus(auth: BusinessAuthUser, invoiceId: string, status: ItcStatus, remarks?: string) {
    await this.invoice(auth.businessId, invoiceId);

    return this.setItc(auth, invoiceId, status, remarks ?? null, { configured: this.gstr2b.configured, provider: this.gstr2b.name });
  }

  private async setItc(auth: BusinessAuthUser, invoiceId: string, status: ItcStatus, remarks: string | null, extra: Record<string, unknown>) {
    const [row] = await this.sequelize.query<{ itc_status: ItcStatus; itc_checked_at: Date; itc_remarks: string | null }>(
      `UPDATE purchasemgmt.purchase_invoice_register
          SET itc_status = $3, itc_remarks = $4, itc_checked_at = now(), updated_by = $5, updated_at = now()
        WHERE business_id = $1 AND id = $2
        RETURNING itc_status, itc_checked_at, itc_remarks`,
      { bind: [auth.businessId, invoiceId, status, remarks, auth.actorId], type: QueryTypes.SELECT },
    );

    return { ...extra, ...row };
  }

  private async invoice(businessId: string, id: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{
      status: string;
      purchase_order_register_id: string | null;
      purchase_challan_register_id: string | null;
      purchase_invoice_no: string | null;
      purchase_invoice_date: string;
      supplier_gstin: string | null;
      recipient_gstin: string | null;
      taxable_amount: string;
      igst_amount: string;
      cgst_amount: string;
      sgst_amount: string;
      cess_amount: string;
      itc_status: ItcStatus;
      itc_checked_at: Date | null;
      itc_remarks: string | null;
    }>(
      `SELECT i.status, i.purchase_order_register_id, i.purchase_challan_register_id, i.purchase_invoice_no, i.purchase_invoice_date,
              i.supplier_gstin, g.gstin AS recipient_gstin, i.taxable_amount, i.igst_amount, i.cgst_amount, i.sgst_amount, i.cess_amount,
              i.itc_status, i.itc_checked_at, i.itc_remarks
         FROM purchasemgmt.purchase_invoice_register i
         JOIN mastercreations.location_master l ON l.business_id = i.business_id AND l.id = i.location_master_id
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE i.business_id = $1 AND i.id = $2`,
      { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new NotFoundException({ message: 'Purchase invoice not found', details: { code: 'PURCHASE_DOCUMENT_NOT_FOUND' } });

    return row;
  }

  private async aggregate(businessId: string, reg: 'purchase_order_register' | 'purchase_challan_register', id: string, transaction?: Transaction) {
    const rows = await this.sequelize.query<{ item_master_id: string; qty: string; taxable: string }>(
      `SELECT item_master_id, sum(item_child_qty) AS qty, sum(taxable_value) AS taxable
         FROM purchasemgmt.${reg}_details WHERE business_id = $1 AND ${reg}_id = $2 GROUP BY item_master_id`,
      { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
    );

    return new Map<string, Agg>(rows.map((r) => [r.item_master_id, { qty: D(r.qty), taxable: D(r.taxable) }]));
  }

  private async itemNames(businessId: string, ids: string[], transaction?: Transaction) {
    if (!ids.length) return new Map<string, string>();

    const rows = await this.sequelize.query<{ id: string; item_name: string }>(
      'SELECT id, item_name FROM inventorymgmt.item_master WHERE business_id = $1 AND id = ANY($2::uuid[])',
      { bind: [businessId, [...new Set(ids)]], type: QueryTypes.SELECT, transaction },
    );

    return new Map(rows.map((r) => [r.id, r.item_name]));
  }
}
