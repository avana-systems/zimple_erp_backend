import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty, rate4 } from '../../../common/utils/money.util';
import { loadTiers, pickTier, PriceTierRow, tierRate } from '../../inventorymgmt/item-price-tier/item-price-tier.util';
import { PostingLocation } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { orderLineFulfilmentSql } from './order-fulfilment.util';
import { parseScaleLabel } from './sales-pricing.util';
import { computeSalesLine, SalesTaxResult } from './sales-tax.util';

export interface SalesSettingRow {
  id: string;
  price_includes_tax: boolean;
  max_line_discount_pct: string;
  max_bill_discount_pct: string;
  round_off_to: string;
  allow_credit_sales: boolean;
  require_open_shift: boolean;
  bill_number_prefix: string;
  return_number_prefix: string;
  credit_note_prefix: string;
  credit_note_validity_days: number;
  /** Absent until migration 20261224000100 has run. */
  quotation_validity_days?: number;
  quotation_terms?: string | null;
  allow_sale_above_mrp: boolean;
  scale_barcode_enabled: boolean;
  scale_barcode_prefixes: string;
  scale_plu_length: number;
  scale_value_type: string;
  scale_value_decimals: number;
}

export interface CustomerRow {
  id: string;
  customer_name: string;
  customer_phone: string | null;
  customer_gstin: string | null;
  customer_state_code: string | null;
  customer_allow_credit: boolean;
  customer_credit_limit: string | null;
  customer_account_id: string | null;
  is_active: boolean;
  customer_tier?: string | null;
  customer_add1?: string | null;
  customer_add2?: string | null;
  customer_city?: string | null;
  customer_pincode?: string | null;
}

/** One requested sales line (scan or pick). */
export interface SalesLineRequest {
  item_master_id?: string;
  /** Scanned code: child barcode, manufacturer barcode or product code. */
  code?: string;
  item_child_barcode_id?: string;
  item_qty: string;
  item_sale_rate?: string;
  discount_pct?: string;
  discount_amount?: string;
  item_tax_master_id?: string;
  serial_numbers?: string[];
  source_line_id?: string;
}

export interface BuildLinesOptions {
  auth: BusinessAuthUser;
  transaction: Transaction;
  location: PostingLocation;
  settings: SalesSettingRow;
  interState: boolean;
  inclusive: boolean;
  /** Split each line over stock lots (FEFO) when no lot is named — bills and delivery challans. */
  allocateLots: boolean;
  /** Price lines without a rate from the item's quantity tiers (inventorymgmt.item_price_tier) — sales documents. */
  tierPricing?: boolean;
}

/** Stock a location can still promise per item: on hand less active reservations (optionally not counting one document's). */
export interface ItemAvailability {
  item_master_id: string;
  on_hand: string;
  reserved: string;
  available: string;
}

/** Sales documents linked by source_doc_type / source_doc_id (quotation → order → proforma → challan). */
const SOURCE_TABLES: Record<string, string> = {
  sales_quotation: 'sales_quotation_register',
  sales_order: 'sales_order_register',
  sales_proforma: 'sales_proforma_register',
  sales_delivery_challan: 'sales_delivery_challan_register',
};

export interface BuiltLine {
  row: Record<string, unknown>;
  tax: SalesTaxResult;
  serial_numbers: string[];
  /** false for bundles: their stock moves through the components (StockPostingService.explodeBundleOut). */
  is_stock_tracked: boolean;
  /** A hybrid (bundle) item: no lot of its own; selling it takes its components out of stock. */
  is_bundle: boolean;
}

/** Settings, customers, shifts, day-end locks and line building shared by POS bills and sales documents. */
@Injectable()
export class SalesContextService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly posting: StockPostingService,
    private readonly permissions: ActorPermissionService,
  ) {}

  /** A bill / document discount above max_bill_discount_pct of the line total needs salesmgmt.discount.override. */
  async assertBillDiscount(auth: BusinessAuthUser, discount: string, lineTotal: string, settings: SalesSettingRow, transaction?: Transaction) {
    if (D(lineTotal).lte(0) || D(discount).div(lineTotal).times(100).lte(settings.max_bill_discount_pct)) return;

    await this.permissions.assert(auth, 'salesmgmt.discount.override', `Discount is above the ${D(settings.max_bill_discount_pct).toFixed(2)}% limit`, transaction);
  }

  async settings(businessId: string, transaction?: Transaction): Promise<SalesSettingRow> {
    await this.sequelize.query('INSERT INTO salesmgmt.sales_setting (business_id) VALUES ($1) ON CONFLICT (business_id) DO NOTHING', {
      bind: [businessId],
      transaction,
    });
    const [row] = await this.sequelize.query<SalesSettingRow>('SELECT * FROM salesmgmt.sales_setting WHERE business_id = $1', {
      bind: [businessId],
      type: QueryTypes.SELECT,
      transaction,
    });

    return row;
  }

  async customer(businessId: string, id: string, transaction?: Transaction): Promise<CustomerRow> {
    const [row] = await this.sequelize.query<CustomerRow>('SELECT * FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2', {
      bind: [businessId, id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (!row) throw new BadRequestException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });
    if (!row.is_active) throw new BadRequestException({ message: 'Customer is inactive', details: { code: 'INACTIVE_REFERENCE' } });

    return row;
  }

  /** Inter-state only for a GST-registered customer in another state (B2C counter sales are local). */
  interState(location: PostingLocation, customer: Pick<CustomerRow, 'customer_gstin' | 'customer_state_code'> | null): boolean {
    return !!customer?.customer_gstin && !!customer.customer_state_code && customer.customer_state_code !== location.state_code;
  }

  async assertDayOpen(businessId: string, locationId: string, date: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ status: string }>(
      `SELECT status FROM salesmgmt.day_end_closing WHERE business_id = $1 AND location_master_id = $2 AND business_date = $3::date AND status = 'closed'`,
      { bind: [businessId, locationId, date], type: QueryTypes.SELECT, transaction },
    );

    if (row) throw new ConflictException({ message: `Business day ${date} is closed at this location`, details: { code: 'DAY_CLOSED' } });
  }

  async openShift(businessId: string, counterId: string, locationId: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ id: string; location_master_id: string; business_date: string }>(
      `SELECT id, location_master_id, business_date FROM salesmgmt.cashier_shift WHERE business_id = $1 AND counter_master_id = $2 AND status = 'open'`,
      { bind: [businessId, counterId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new ConflictException({ message: 'No open shift on this counter', details: { code: 'SHIFT_NOT_OPEN' } });
    if (row.location_master_id !== locationId) throw new BadRequestException({ message: 'Counter belongs to another location', details: { code: 'COUNTER_LOCATION_MISMATCH' } });

    return row;
  }

  async defaultSalesType(businessId: string, transaction?: Transaction): Promise<string> {
    const [row] = await this.sequelize.query<{ id: string }>(
      'SELECT id FROM salesmgmt.sales_type WHERE business_id = $1 AND is_active ORDER BY sales_type_code LIMIT 1',
      { bind: [businessId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new BadRequestException({ message: 'No sales type configured', details: { code: 'SALES_TYPE_REQUIRED' } });

    return row.id;
  }

  async modeOfPayment(businessId: string, id: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ id: string; mop_type: string; mop_account_id: string | null; is_active: boolean; mop_name: string }>(
      'SELECT id, mop_type, mop_account_id, is_active, mop_name FROM accounts.mode_of_payment WHERE business_id = $1 AND id = $2',
      { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new BadRequestException({ message: 'Payment mode not found', details: { code: 'MOP_NOT_FOUND' } });
    if (!row.is_active) throw new BadRequestException({ message: `Payment mode ${row.mop_name} is inactive`, details: { code: 'INACTIVE_REFERENCE' } });

    return row;
  }

  async mopByType(businessId: string, type: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ id: string; mop_account_id: string | null }>(
      'SELECT id, mop_account_id FROM accounts.mode_of_payment WHERE business_id = $1 AND mop_type = $2 AND is_active ORDER BY mop_code LIMIT 1',
      { bind: [businessId, type], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new BadRequestException({ message: `No active ${type} payment mode`, details: { code: 'MOP_NOT_FOUND' } });

    return row;
  }

  /** Resolves item / lot / rate / GST for each requested line; bills split lines over lots. */
  async buildLines(requests: SalesLineRequest[], o: BuildLinesOptions): Promise<BuiltLine[]> {
    const out: BuiltLine[] = [];
    const { auth, transaction } = o;
    let tiersOf = new Map<string, PriceTierRow[]>();

    if (o.tierPricing) {
      const ids = requests.filter((r) => !r.item_sale_rate && r.item_master_id).map((r) => r.item_master_id!);

      tiersOf = await this.tiersFor(auth.businessId, ids, transaction);
    }

    for (const [index, req] of requests.entries()) {
      const n = index + 1;
      const fail: (message: string, code: string) => never = (message, code) => {
        throw new BadRequestException({ message: `Line ${n}: ${message}`, details: { code, line: n } });
      };

      if (D(req.item_qty).lte(0)) fail('quantity must be greater than zero', 'INVALID_QTY');

      let itemId = req.item_master_id;
      let lotId = req.item_child_barcode_id;
      let barcode: string | null = null;
      /** Quantity sold: item_qty, or weight read from a weighing-scale label × item_qty (labels scanned). */
      let lineQty = req.item_qty;
      const scale = req.code && !itemId ? parseScaleLabel(o.settings, req.code) : null;

      if (scale) {
        const [plu] = await this.sequelize.query<{ id: string; item_default_sales_rate: string | null }>(
          `SELECT id, item_default_sales_rate FROM inventorymgmt.item_master WHERE business_id = $1 AND ltrim(item_plu_code, '0') = ltrim($2, '0') AND $2 ~ '^[0-9]+$'`,
          { bind: [auth.businessId, scale.plu], type: QueryTypes.SELECT, transaction },
        );

        if (!plu) fail(`no item with PLU ${scale.plu} (scale label ${req.code})`, 'PLU_NOT_FOUND');
        itemId = plu.id;
        barcode = req.code!;
        if (scale.qty) lineQty = qty(D(scale.qty).times(req.item_qty));
        else {
          const rate = req.item_sale_rate ?? plu.item_default_sales_rate;

          if (!rate || D(rate).lte(0)) fail(`price label needs a sale rate on PLU ${scale.plu}`, 'RATE_REQUIRED');
          lineQty = qty(D(scale.amount).div(rate).times(req.item_qty));
          if (D(lineQty).lte(0)) fail('scale label quantity is zero', 'INVALID_QTY');
        }
      }

      if (req.code && !itemId) {
        const resolved = await this.resolveCode(auth.businessId, req.code, transaction);

        if (!resolved) fail(`no item or lot for "${req.code}"`, 'CODE_NOT_FOUND');
        itemId = resolved.item_master_id;
        lotId = lotId ?? resolved.item_child_barcode_id ?? undefined;
        barcode = req.code;
      }
      if (!itemId) fail('item_master_id or code is required', 'ITEM_REQUIRED');

      const [item] = await this.sequelize.query<{
        id: string;
        item_name: string;
        is_active: boolean;
        item_tax_master_id: string;
        item_default_sales_rate: string | null;
        item_default_mrp: string | null;
        is_stock_tracked: boolean;
        item_structure: string;
      }>(
        `SELECT im.id, im.item_name, im.is_active, im.item_tax_master_id, im.item_default_sales_rate, im.item_default_mrp, it.is_stock_tracked, im.item_structure
           FROM inventorymgmt.item_master im JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
          WHERE im.business_id = $1 AND im.id = $2`,
        { bind: [auth.businessId, itemId], type: QueryTypes.SELECT, transaction },
      );

      if (!item) fail('item not found', 'ITEM_NOT_FOUND');
      if (!item.is_active) fail(`${item.item_name} is inactive`, 'INACTIVE_REFERENCE');

      const isBundle = item.item_structure === 'bundle';

      if (isBundle) item.is_stock_tracked = false;

      const taxId = req.item_tax_master_id ?? item.item_tax_master_id;
      const [tax] = await this.sequelize.query<{ item_tax_rate: string; item_cess_rate: string }>(
        'SELECT item_tax_rate, item_cess_rate FROM inventorymgmt.item_tax_master WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, taxId], type: QueryTypes.SELECT, transaction },
      );

      if (!tax) fail('GST slab not found', 'TAX_NOT_FOUND');

      // Which lots the line draws from.
      type Slice = { lot: { id: string; item_child_barcode: string; item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null } | null; qty: string };
      let slices: Slice[];

      if (lotId) {
        const [lot] = await this.sequelize.query<NonNullable<Slice['lot']> & { item_master_id: string }>(
          `SELECT id, item_master_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate
             FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2`,
          { bind: [auth.businessId, lotId], type: QueryTypes.SELECT, transaction },
        );

        if (!lot || lot.item_master_id !== itemId) fail('lot does not belong to the item', 'LOT_ITEM_MISMATCH');
        slices = [{ lot, qty: lineQty }];
      } else if (o.allocateLots && item.is_stock_tracked) {
        const picks = await this.posting.allocate(auth.businessId, o.location.id, itemId, lineQty, transaction);

        slices = picks.map((p) => ({
          lot: { id: p.item_child_barcode_id, item_child_barcode: p.item_child_barcode, item_child_purchase_rate: p.item_child_purchase_rate, item_child_mrp: p.item_child_mrp, item_child_sales_rate: p.item_child_sales_rate },
          qty: p.qty,
        }));
      } else {
        slices = [{ lot: null, qty: lineQty }];
      }

      // Documents without a lot are priced from the newest lot in stock at the location (then any lot).
      let fallbackRate: string | null = null;
      let fallbackMrp: string | null = null;

      if (!req.item_sale_rate && !item.item_default_sales_rate && slices.some((x) => !x.lot)) {
        const [latest] = await this.sequelize.query<{ item_child_sales_rate: string | null; item_child_mrp: string | null }>(
          `SELECT c.item_child_sales_rate, c.item_child_mrp FROM inventorymgmt.item_child_barcode c
             LEFT JOIN inventorymgmt.stock_register r ON r.business_id = c.business_id AND r.item_child_barcode_id = c.id AND r.location_master_id = $3
            WHERE c.business_id = $1 AND c.item_master_id = $2 AND c.item_child_sales_rate IS NOT NULL
            ORDER BY (COALESCE(r.item_qty, 0) > 0) DESC, c.created_at DESC LIMIT 1`,
          { bind: [auth.businessId, itemId, o.location.id], type: QueryTypes.SELECT, transaction },
        );

        fallbackRate = latest?.item_child_sales_rate ?? null;
        fallbackMrp = latest?.item_child_mrp ?? null;
      }

      const serials = [...(req.serial_numbers ?? [])];
      const pctFromAmount =
        !req.discount_pct && req.discount_amount && slices.length > 1
          ? D(req.discount_amount).div(D(lineQty).times(req.item_sale_rate ?? slices[0].lot?.item_child_sales_rate ?? item.item_default_sales_rate ?? 1)).times(100).toFixed(4)
          : undefined;

      // Quantity tiers ("Tier Pricing") price the whole line on its total quantity when no rate was sent.
      if (o.tierPricing && !req.item_sale_rate && !tiersOf.has(itemId)) tiersOf = new Map([...tiersOf, ...(await this.tiersFor(auth.businessId, [itemId], transaction))]);

      const tier = o.tierPricing && !req.item_sale_rate ? pickTier(tiersOf.get(itemId) ?? [], lineQty) : null;

      for (const slice of slices) {
        const mrp = slice.lot?.item_child_mrp ?? item.item_default_mrp ?? fallbackMrp;
        const tiered = tier ? tierRate(tier, mrp) : null;
        const rate = req.item_sale_rate ?? tiered ?? slice.lot?.item_child_sales_rate ?? item.item_default_sales_rate ?? fallbackRate;

        if (rate === null || rate === undefined) fail(`no sale rate for ${item.item_name}; send item_sale_rate`, 'RATE_REQUIRED');
        if (mrp && D(rate).gt(mrp) && !o.settings.allow_sale_above_mrp) fail(`rate ${money(rate)} is above MRP ${money(mrp)}`, 'ABOVE_MRP');

        let amounts: SalesTaxResult;

        try {
          amounts = computeSalesLine({
            qty: slice.qty,
            rate,
            discount_pct: req.discount_pct ?? pctFromAmount,
            discount_amount: pctFromAmount ? undefined : req.discount_amount,
            gst_rate: tax.item_tax_rate,
            cess_rate: tax.item_cess_rate,
            inclusive: o.inclusive,
            interState: o.interState,
          });
        } catch (error) {
          fail((error as Error).message, 'INVALID_DISCOUNT');
        }

        let overrideBy: string | null = null;

        if (D(amounts.discount_pct).gt(o.settings.max_line_discount_pct)) {
          await this.permissions.assert(
            auth,
            'salesmgmt.discount.override',
            `Line ${n}: discount ${D(amounts.discount_pct).toFixed(2)}% is above the ${D(o.settings.max_line_discount_pct).toFixed(2)}% limit`,
            transaction,
          );
          overrideBy = auth.actorId;
        }

        const take = slices.length > 1 ? serials.splice(0, Number(D(slice.qty).toFixed(0))) : serials;

        out.push({
          row: {
            item_master_id: itemId,
            item_barcode: barcode,
            item_child_barcode_id: slice.lot?.id ?? null,
            item_child_barcode: slice.lot?.item_child_barcode ?? null,
            item_mrp: mrp ? money(mrp) : null,
            item_pur_rate: slice.lot ? rate4(slice.lot.item_child_purchase_rate) : null,
            item_sale_rate: money(rate),
            item_qty: qty(slice.qty),
            discount_pct: amounts.discount_pct,
            discount_amount: amounts.discount_amount,
            item_tax_master_id: taxId,
            item_gst_rate: D(tax.item_tax_rate).toFixed(4),
            cess_rate: D(tax.item_cess_rate).toFixed(4),
            taxable_value: amounts.taxable_value,
            cgst_amount: amounts.cgst_amount,
            sgst_amount: amounts.sgst_amount,
            igst_amount: amounts.igst_amount,
            cess_amount: amounts.cess_amount,
            item_row_total: amounts.item_row_total,
            discount_override_by: overrideBy,
            source_line_id: req.source_line_id ?? null,
            ...(o.tierPricing ? { price_tier_no: tiered ? tier!.tier_no : null } : {}),
          },
          tax: amounts,
          serial_numbers: take,
          is_stock_tracked: item.is_stock_tracked,
          is_bundle: isBundle,
        });
      }
    }

    return out.map((l, i) => ({ ...l, row: { ...l.row, line_no: i + 1 } }));
  }

  private tiersFor(businessId: string, itemIds: string[], transaction?: Transaction) {
    return loadTiers(this.sequelize, businessId, itemIds, transaction);
  }

  /**
   * On hand, reserved and available (on hand − active reservations) per item at a location; lapsed reservations
   * expire first. excludeDocId leaves one document's own reservations out (an order re-checking itself).
   */
  async availability(businessId: string, locationId: string, itemIds: string[], excludeDocId?: string | null, transaction?: Transaction): Promise<Map<string, ItemAvailability>> {
    const ids = [...new Set(itemIds)];
    const out = new Map<string, ItemAvailability>();

    if (!ids.length) return out;

    await this.sequelize.query(
      `UPDATE inventorymgmt.stock_reservation SET status = 'expired', updated_at = now()
        WHERE business_id = $1 AND location_master_id = $2 AND status = 'active' AND expires_at IS NOT NULL AND expires_at < now()`,
      { bind: [businessId, locationId], transaction },
    );

    const rows = await this.sequelize.query<ItemAvailability>(
      `SELECT i.id AS item_master_id,
              round(COALESCE(s.on_hand, 0), 3)::text AS on_hand,
              round(COALESCE(r.reserved, 0), 3)::text AS reserved,
              round(COALESCE(s.on_hand, 0) - COALESCE(r.reserved, 0), 3)::text AS available
         FROM unnest($3::uuid[]) AS i(id)
         LEFT JOIN (SELECT item_master_id, sum(item_qty) AS on_hand FROM inventorymgmt.stock_register
                     WHERE business_id = $1 AND location_master_id = $2 AND item_master_id = ANY($3::uuid[]) GROUP BY 1) s ON s.item_master_id = i.id
         LEFT JOIN (SELECT item_master_id, sum(reserved_qty - fulfilled_qty) AS reserved FROM inventorymgmt.stock_reservation
                     WHERE business_id = $1 AND location_master_id = $2 AND status = 'active' AND item_master_id = ANY($3::uuid[])
                       AND ($4::uuid IS NULL OR source_doc_id <> $4) GROUP BY 1) r ON r.item_master_id = i.id`,
      { bind: [businessId, locationId, ids, excludeDocId ?? null], type: QueryTypes.SELECT, transaction },
    );

    for (const r of rows) out.set(r.item_master_id, r);

    return out;
  }

  /** The sales order a document descends from (itself when it is one), following source links up to the quotation. */
  async rootOrderId(businessId: string, docType: string | null | undefined, docId: string | null | undefined, transaction?: Transaction): Promise<string | null> {
    let type = docType ?? null;
    let id = docId ?? null;

    for (let hops = 0; type && id && hops < 4; hops++) {
      if (type === 'sales_order') return id;

      const table = SOURCE_TABLES[type];

      if (!table) return null;

      const [row] = await this.sequelize.query<{ source_doc_type: string | null; source_doc_id: string | null }>(
        `SELECT source_doc_type, source_doc_id FROM salesmgmt.${table} WHERE business_id = $1 AND id = $2`,
        { bind: [businessId, id], type: QueryTypes.SELECT, transaction },
      );

      type = row?.source_doc_type ?? null;
      id = row?.source_doc_id ?? null;
    }

    return null;
  }

  /** Goods of the order have left (billed or delivered): its reservations shrink to what is still to go out. */
  fulfilOrderReservations(businessId: string, orderId: string, transaction: Transaction) {
    return this.syncOrderReservations(businessId, orderId, transaction);
  }

  /** The bill / challan that took the goods out was cancelled: the order holds that stock again (unless the order was cancelled). */
  reopenOrderReservations(businessId: string, orderId: string, transaction: Transaction) {
    return this.syncOrderReservations(businessId, orderId, transaction);
  }

  /**
   * Matches a confirmed order's reservations to what is still to leave the store, per order line: a line reserves
   * at most its ordered qty less what bills / challans already took out (order-fulfilment.util), so a part-billed
   * order keeps holding the balance and a cancelled bill gives its qty back. Once the order was carried whole into
   * a challan that is out, or a proforma that is billed, nothing more can leave against it: everything is fulfilled.
   * Cancelled orders and expired reservations are left alone.
   */
  async syncOrderReservations(businessId: string, orderId: string, transaction: Transaction) {
    await this.sequelize.query(
      `WITH o AS (
         SELECT h.id,
                COALESCE((h.converted_doc_type = 'sales_delivery_challan' AND EXISTS (
                            SELECT 1 FROM salesmgmt.sales_delivery_challan_register c WHERE c.business_id = h.business_id AND c.id = h.converted_doc_id AND c.status = 'posted'))
                      OR (h.converted_doc_type = 'sales_proforma' AND EXISTS (
                            SELECT 1 FROM salesmgmt.sales_proforma_register p WHERE p.business_id = h.business_id AND p.id = h.converted_doc_id AND p.status = 'posted' AND p.converted_doc_id IS NOT NULL)), false) AS closed
           FROM salesmgmt.sales_order_register h
          WHERE h.business_id = $1 AND h.id = $2 AND h.status = 'posted'),
       f AS (${orderLineFulfilmentSql('o.id = $2')}),
       x AS (
         SELECT r.id, r.reserved_qty,
                CASE WHEN o.closed THEN r.reserved_qty
                     ELSE r.reserved_qty - LEAST(r.reserved_qty, GREATEST(0, (f.item_qty - f.delivered_qty)
                            - COALESCE(sum(r.reserved_qty) OVER (PARTITION BY r.source_line_id ORDER BY r.created_at, r.id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0)))
                END AS fulfilled
           FROM inventorymgmt.stock_reservation r
           JOIN o ON o.id = r.source_doc_id
           LEFT JOIN f ON f.order_line_id = r.source_line_id
          WHERE r.business_id = $1 AND r.source_doc_type = 'sales_order' AND r.source_doc_id = $2 AND r.status IN ('active', 'fulfilled'))
       UPDATE inventorymgmt.stock_reservation r
          SET fulfilled_qty = COALESCE(x.fulfilled, x.reserved_qty),
              status = CASE WHEN COALESCE(x.fulfilled, x.reserved_qty) >= x.reserved_qty THEN 'fulfilled' ELSE 'active' END,
              updated_at = now()
         FROM x
        WHERE r.id = x.id`,
      { bind: [businessId, orderId], transaction },
    );
  }

  async resolveCode(businessId: string, code: string, transaction?: Transaction) {
    const value = code.trim();
    const [row] = await this.sequelize.query<{ item_master_id: string; item_child_barcode_id: string | null }>(
      `SELECT item_master_id, id AS item_child_barcode_id FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_child_barcode = $2
       UNION ALL SELECT item_master_id, NULL FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode = $2
       UNION ALL SELECT id, NULL FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = $2
       UNION ALL SELECT id, NULL FROM inventorymgmt.item_master WHERE business_id = $1 AND ltrim(item_plu_code, '0') = ltrim($2, '0') AND $2 ~ '^[0-9]+$'
       LIMIT 1`,
      { bind: [businessId, value], type: QueryTypes.SELECT, transaction },
    );

    return row ?? null;
  }
}
