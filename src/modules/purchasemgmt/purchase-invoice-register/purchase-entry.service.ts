import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { SupplierPaymentService } from '../supplier-payment/supplier-payment.service';
import { ImportLinesQueryDto, PurchaseItemSearchQueryDto, PurchaseScanQueryDto, QuickCategoriesQueryDto } from './purchase-entry.dto';

type Row = Record<string, unknown>;

/** An item as the purchase entry grid needs it: classification, GST, stock and what this supplier last charged. */
export interface PurchaseItemRow {
  item_master_id: string;
  item_name: string;
  item_master_product_code: string | null;
  item_barcode: string | null;
  item_structure: string;
  /** False for bundles (they hold no stock and are bought as their components). */
  purchasable: boolean;
  item_category_id: string | null;
  item_category_name: string | null;
  item_brand_name: string | null;
  item_unit_name: string | null;
  item_hsn: string | null;
  item_tax_master_id: string | null;
  gst_rate: string | null;
  cess_rate: string | null;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  item_is_serial_tracked: boolean;
  stock_qty: string;
  last_purchase: {
    item_child_purchase_rate: string;
    discount_pct: string;
    item_child_mrp: string | null;
    item_child_free_qty: string;
    batch_no: string | null;
    purchase_invoice_date: string;
    purchase_entry_no: string | null;
  } | null;
  last_rate_any_supplier: string | null;
}

/** Fixed bind positions of itemRows(); filters start at $6. */
const ITEM_SELECT = `
  SELECT im.id AS item_master_id, im.item_name, im.item_master_product_code, im.item_structure,
         im.item_structure <> 'bundle' AS purchasable,
         (SELECT b.item_barcode FROM inventorymgmt.item_barcode b
           WHERE b.business_id = im.business_id AND b.item_master_id = im.id ORDER BY b.is_primary DESC, b.item_barcode_code LIMIT 1) AS item_barcode,
         im.item_category_id, c.item_category_name, br.item_brand_name, u.item_unit_name, h.item_hsn,
         t.id AS item_tax_master_id, t.item_tax_rate AS gst_rate, t.item_cess_rate AS cess_rate,
         im.item_default_mrp, im.item_default_sales_rate, im.item_is_batch_tracked, im.item_is_expiry_tracked, im.item_is_serial_tracked,
         COALESCE((SELECT sum(sr.item_qty) FROM inventorymgmt.stock_register sr
                    WHERE sr.business_id = im.business_id AND sr.item_master_id = im.id
                      AND ($3::uuid IS NULL OR sr.location_master_id = $3)), 0) AS stock_qty,
         CASE WHEN ls.item_child_purchase_rate IS NULL THEN NULL ELSE json_build_object(
           'item_child_purchase_rate', ls.item_child_purchase_rate::text, 'discount_pct', ls.discount_pct::text, 'item_child_mrp', ls.item_child_mrp::text,
           'item_child_free_qty', ls.item_child_free_qty::text, 'batch_no', ls.batch_no,
           'purchase_invoice_date', ls.purchase_invoice_date, 'purchase_entry_no', ls.purchase_entry_no) END AS last_purchase,
         la.item_child_purchase_rate AS last_rate_any_supplier
    FROM inventorymgmt.item_master im
    LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
    LEFT JOIN inventorymgmt.item_brand br ON br.business_id = im.business_id AND br.id = im.item_brand_id
    LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
    LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
    LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
    LEFT JOIN LATERAL (
      SELECT d.item_child_purchase_rate, d.discount_pct, d.item_child_mrp, d.item_child_free_qty, d.batch_no, i.purchase_invoice_date, i.purchase_entry_no
        FROM purchasemgmt.purchase_invoice_register_details d
        JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
       WHERE $2::uuid IS NOT NULL AND d.business_id = im.business_id AND d.item_master_id = im.id AND i.status = 'posted' AND i.account_master_id = $2
       ORDER BY i.purchase_invoice_date DESC, i.purchase_invoice_register_code DESC, d.line_no LIMIT 1) ls ON true
    LEFT JOIN LATERAL (
      SELECT d.item_child_purchase_rate
        FROM purchasemgmt.purchase_invoice_register_details d
        JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
       WHERE d.business_id = im.business_id AND d.item_master_id = im.id AND i.status = 'posted'
       ORDER BY i.purchase_invoice_date DESC, i.purchase_invoice_register_code DESC LIMIT 1) la ON true
   WHERE im.business_id = $1 AND im.is_active`;

/**
 * Read models behind the Purchase Invoice entry screen (everything except saving, which is the invoice register):
 * supplier side panel, item scan / search with last purchase terms, rapid inward categories and PO / GRN import.
 */
@Injectable()
export class PurchaseEntryService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly accounts: AccountsMasterService,
    private readonly payments: SupplierPaymentService,
  ) {}

  // ------------------------------------------------------------------ supplier panel

  /**
   * Supplier card: vendor code, GSTIN, address, tier, payment terms, ledger balance and credit limit use
   * ("LEDGER BALANCE ₹4,82,900 · 82% Limit · Net 30 Days").
   * Ledger balance (payable, Cr positive) = opening balance + posted bills − posted returns − posted payments.
   */
  async supplierPanel(businessId: string, supplierId: string) {
    const supplier = await this.accounts.getSupplier(businessId, supplierId);
    const [totals] = await this.sequelize.query<{ invoiced: string; returned: string; paid: string; bills: number; last_bill: Row | null }>(
      `SELECT
         (SELECT COALESCE(sum(net_amount), 0) FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS invoiced,
         (SELECT COALESCE(sum(net_amount), 0) FROM purchasemgmt.purchase_returns_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS returned,
         (SELECT COALESCE(sum(amount), 0) FROM purchasemgmt.supplier_payment WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS paid,
         (SELECT count(*)::int FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') AS bills,
         (SELECT json_build_object('id', id, 'purchase_entry_no', purchase_entry_no, 'purchase_invoice_no', purchase_invoice_no,
                                   'purchase_invoice_date', purchase_invoice_date, 'net_amount', net_amount::text)
            FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'
           ORDER BY purchase_invoice_date DESC, purchase_invoice_register_code DESC LIMIT 1) AS last_bill`,
      { bind: [businessId, supplierId], type: QueryTypes.SELECT },
    );
    const [open, advances] = await Promise.all([this.payments.outstanding(businessId, supplierId), this.payments.advances(businessId, supplierId)]);
    const today = todayIst();
    const opening = supplier.acc_opp_bal_type === 'Dr' ? D(supplier.acc_opp_bal).neg() : D(supplier.acc_opp_bal);
    const balance = opening.plus(totals.invoiced).minus(totals.returned).minus(totals.paid);
    const limit = supplier.acc_cred_limit ? D(supplier.acc_cred_limit) : null;
    const overdue = open.filter((o) => (o.due_date ?? o.purchase_invoice_date) < today);
    const sum = (rows: { outstanding?: string; available?: string }[], key: 'outstanding' | 'available') =>
      money(rows.reduce((acc, r) => acc.plus(r[key] ?? 0), new Decimal(0)));
    const days = supplier.acc_cred_period ?? 0;

    return {
      account_master_id: supplier.id,
      vendor_code: `VEND-${String(supplier.accounts_master_code).padStart(5, '0')}`,
      acc_name: supplier.acc_name,
      acc_gstin: supplier.acc_gstin,
      acc_state_code: supplier.acc_state_code,
      address: [supplier.acc_add1, supplier.acc_add2, [supplier.acc_city, supplier.acc_pincode].filter(Boolean).join(' - ')].filter(Boolean).join(', ') || null,
      acc_mob: supplier.acc_mob,
      acc_email: supplier.acc_email,
      acc_supplier_tier: supplier.acc_supplier_tier,
      is_active: supplier.is_active,
      payment_terms: { credit_days: days, label: days > 0 ? `Net ${days} Days` : 'Immediate' },
      ledger: {
        opening_balance: money(opening),
        invoiced: money(totals.invoiced),
        returned: money(totals.returned),
        paid: money(totals.paid),
        /** Positive = we owe the supplier. */
        balance: money(balance),
        balance_type: balance.isNegative() ? 'Dr' : 'Cr',
      },
      credit: {
        limit: limit ? money(limit) : null,
        used_pct: limit && limit.gt(0) ? Decimal.max(0, balance).div(limit).times(100).toFixed(2) : null,
        available: limit ? money(limit.minus(Decimal.max(0, balance))) : null,
        over_limit: limit ? balance.gt(limit) : false,
      },
      outstanding: { bills: open.length, amount: sum(open, 'outstanding'), overdue_bills: overdue.length, overdue_amount: sum(overdue, 'outstanding') },
      advances: { count: advances.length, available: sum(advances, 'available') },
      posted_bills: totals.bills,
      last_bill: totals.last_bill,
    };
  }

  // ------------------------------------------------------------------ items

  /** "Search Item Name, Brand, HSN…" (ALT+S): matches name, SKU, brand, HSN prefix or exact barcode. Items this supplier sold before come first. */
  async searchItems(businessId: string, q: PurchaseItemSearchQueryDto): Promise<PurchaseItemRow[]> {
    const term = q.search?.trim() ?? '';
    const where = `
      AND ($6::text = '' OR im.item_name ILIKE $7 OR im.item_master_product_code ILIKE $7 OR br.item_brand_name ILIKE $7 OR h.item_hsn LIKE $8
           OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = im.business_id AND b.item_master_id = im.id AND b.item_barcode = $6))
      AND ($9::uuid IS NULL OR im.item_category_id = $9
           OR EXISTS (SELECT 1 FROM inventorymgmt.item_master_category_link cl WHERE cl.business_id = im.business_id AND cl.item_master_id = im.id AND cl.item_category_id = $9))
      AND ($10::boolean IS NOT TRUE OR ls.item_child_purchase_rate IS NOT NULL)`;

    return this.itemRows(businessId, q.account_master_id ?? null, q.location_master_id ?? null, q.limit ?? 25, where, [
      term,
      `%${term}%`,
      `${term}%`,
      q.item_category_id ?? null,
      q.supplier_items_only ?? false,
    ]);
  }

  /** "Scan Barcode, EAN, or SKU (F2)": lot barcode → item barcode → SKU, with the item's purchase row. */
  async scan(businessId: string, code: string, q: PurchaseScanQueryDto) {
    const value = code.trim();

    if (!value) throw new BadRequestException({ message: 'Scan a code', details: { code: 'CODE_REQUIRED' } });

    const [lot] = await this.sequelize.query<{ item_master_id: string } & Row>(
      `SELECT item_master_id, id AS item_child_barcode_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate,
              batch_no, mfg_date, expiry_date
         FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_child_barcode = $2`,
      { bind: [businessId, value], type: QueryTypes.SELECT },
    );
    let match: 'child_barcode' | 'item_barcode' | 'product_code' = 'child_barcode';
    let itemId = lot?.item_master_id;

    if (!itemId) {
      const [found] = await this.sequelize.query<{ item_master_id: string; match: 'item_barcode' | 'product_code' }>(
        `SELECT item_master_id, 'item_barcode' AS match FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode = $2
         UNION ALL
         SELECT id, 'product_code' FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = upper($2)
         LIMIT 1`,
        { bind: [businessId, value], type: QueryTypes.SELECT },
      );

      itemId = found?.item_master_id;
      match = found?.match ?? match;
    }
    if (!itemId) throw new NotFoundException({ message: `No item or lot for "${value}"`, details: { code: 'CODE_NOT_FOUND' } });

    const [item] = await this.itemRows(businessId, q.account_master_id ?? null, q.location_master_id ?? null, 1, 'AND im.id = $6', [itemId]);

    if (!item) throw new NotFoundException({ message: `Item for "${value}" is inactive`, details: { code: 'INACTIVE_REFERENCE' } });

    const { item_master_id: _ignored, ...lotFields } = lot ?? ({} as Row);

    return { match, scanned: value, item, lot: lot ? lotFields : null };
  }

  /**
   * "Rapid Inward Templates & FMCG Categories": categories with their SKU count, GST rates and most common HSN
   * ("Staples & Atta · 24 SKUs · HSN 1101", "Edible Oils · 18 SKUs · 5% GST"). With a supplier, also how many of
   * those SKUs the supplier has billed before; supplier_items_only keeps just those categories.
   */
  async quickCategories(businessId: string, q: QuickCategoriesQueryDto) {
    return this.sequelize.query(
      `WITH items AS (
         SELECT im.id, im.item_category_id, t.item_tax_rate, h.item_hsn,
                ($2::uuid IS NOT NULL AND EXISTS (
                  SELECT 1 FROM purchasemgmt.purchase_invoice_register_details d
                    JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
                   WHERE d.business_id = im.business_id AND d.item_master_id = im.id AND i.account_master_id = $2 AND i.status = 'posted')) AS from_supplier
           FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
          WHERE im.business_id = $1 AND im.is_active AND im.item_structure <> 'bundle' AND im.item_category_id IS NOT NULL)
       SELECT c.id AS item_category_id, c.item_category_name, count(*)::int AS sku_count,
              count(*) FILTER (WHERE items.from_supplier)::int AS supplier_sku_count,
              array_agg(DISTINCT items.item_tax_rate ORDER BY items.item_tax_rate) FILTER (WHERE items.item_tax_rate IS NOT NULL) AS gst_rates,
              mode() WITHIN GROUP (ORDER BY items.item_hsn) AS common_hsn
         FROM items JOIN inventorymgmt.item_category c ON c.business_id = $1 AND c.id = items.item_category_id
        WHERE c.is_active
        GROUP BY c.id, c.item_category_name
       HAVING ($3::boolean IS NOT TRUE OR count(*) FILTER (WHERE items.from_supplier) > 0)
        ORDER BY count(*) FILTER (WHERE items.from_supplier) DESC, count(*) DESC, c.item_category_name
        LIMIT $4`,
      { bind: [businessId, q.account_master_id ?? null, q.supplier_items_only ?? false, q.limit ?? 12], type: QueryTypes.SELECT },
    );
  }

  // ------------------------------------------------------------------ import PO / GRN

  /** "Import PO / GRN": the supplier's posted GRNs not yet billed and posted POs with quantity still to bill. */
  async importSources(businessId: string, supplierId: string) {
    await this.accounts.getSupplier(businessId, supplierId);

    const [challans, orders] = await Promise.all([
      this.sequelize.query(
        `SELECT c.id AS purchase_challan_register_id, c.purchase_challan_no, c.purchase_challan_date, c.location_master_id, c.stock_posted,
                c.purchase_order_register_id, o.purchase_order_no, c.net_amount,
                (SELECT count(*)::int FROM purchasemgmt.purchase_challan_register_details d WHERE d.business_id = c.business_id AND d.purchase_challan_register_id = c.id) AS line_count
           FROM purchasemgmt.purchase_challan_register c
           LEFT JOIN purchasemgmt.purchase_order_register o ON o.business_id = c.business_id AND o.id = c.purchase_order_register_id
          WHERE c.business_id = $1 AND c.account_master_id = $2 AND c.status = 'posted'
            AND NOT EXISTS (SELECT 1 FROM purchasemgmt.purchase_invoice_register i
                             WHERE i.business_id = c.business_id AND i.purchase_challan_register_id = c.id AND i.status <> 'cancelled')
          ORDER BY c.purchase_challan_date, c.purchase_challan_register_code`,
        { bind: [businessId, supplierId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ ordered_qty: string; billed_qty: string } & Row>(
        `SELECT o.id AS purchase_order_register_id, o.purchase_order_no, o.purchase_order_date, o.expected_date, o.location_master_id, o.net_amount,
                (SELECT COALESCE(sum(d.item_child_qty), 0) FROM purchasemgmt.purchase_order_register_details d
                  WHERE d.business_id = o.business_id AND d.purchase_order_register_id = o.id) AS ordered_qty,
                (SELECT COALESCE(sum(d.item_child_qty), 0) FROM purchasemgmt.purchase_invoice_register_details d
                   JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
                  WHERE i.business_id = o.business_id AND i.purchase_order_register_id = o.id AND i.status <> 'cancelled') AS billed_qty
           FROM purchasemgmt.purchase_order_register o
          WHERE o.business_id = $1 AND o.account_master_id = $2 AND o.status = 'posted'
          ORDER BY o.purchase_order_date, o.purchase_order_register_code`,
        { bind: [businessId, supplierId], type: QueryTypes.SELECT },
      ),
    ]);

    return {
      challans,
      orders: orders
        .map((o) => ({ ...o, pending_qty: qty(Decimal.max(0, D(o.ordered_qty).minus(o.billed_qty))) }))
        .filter((o) => D(o.pending_qty).gt(0)),
    };
  }

  /**
   * Invoice lines ready to put in the grid from a GRN (linked line by line; lots carried over when the GRN moved
   * stock) or from a PO (quantity still to bill per item, not linked line by line). The header part goes on the
   * invoice body as purchase_challan_register_id / purchase_order_register_id.
   */
  async importLines(businessId: string, q: ImportLinesQueryDto) {
    if (!!q.purchase_challan_register_id === !!q.purchase_order_register_id) {
      throw new BadRequestException({ message: 'Send exactly one of purchase_challan_register_id or purchase_order_register_id', details: { code: 'IMPORT_SOURCE_REQUIRED' } });
    }

    return q.purchase_challan_register_id ? this.challanLines(businessId, q.purchase_challan_register_id) : this.orderLines(businessId, q.purchase_order_register_id!);
  }

  private async challanLines(businessId: string, challanId: string) {
    const [header] = await this.sequelize.query<{ status: string; stock_posted: boolean } & Row>(
      `SELECT id AS purchase_challan_register_id, purchase_order_register_id, account_master_id, location_master_id, purchase_challan_no,
              purchase_challan_date, status, stock_posted
         FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, challanId], type: QueryTypes.SELECT },
    );

    if (!header) throw new NotFoundException({ message: 'Purchase challan not found', details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
    if (header.status !== 'posted') throw new BadRequestException({ message: 'Only posted challans can be billed', details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });

    const lines = await this.sequelize.query(
      `SELECT d.id AS purchase_challan_register_details_id, d.item_master_id, d.item_barcode, d.item_child_qty, d.item_child_free_qty,
              d.item_child_purchase_rate, d.item_child_mrp, d.item_child_sales_rate, d.discount_pct, d.item_tax_master_id,
              d.batch_no, d.mfg_date, d.expiry_date, CASE WHEN $3 THEN d.item_child_barcode_id END AS item_child_barcode_id, d.is_consignment,
              im.item_name, h.item_hsn, d.gst_rate, u.item_unit_name, d.taxable_value, d.line_total
         FROM purchasemgmt.purchase_challan_register_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE d.business_id = $1 AND d.purchase_challan_register_id = $2
        ORDER BY d.line_no`,
      { bind: [businessId, challanId, header.stock_posted], type: QueryTypes.SELECT },
    );
    const { status: _status, ...rest } = header;

    return { source: 'challan' as const, header: rest, lines };
  }

  private async orderLines(businessId: string, orderId: string) {
    const [header] = await this.sequelize.query<{ status: string } & Row>(
      `SELECT id AS purchase_order_register_id, account_master_id, location_master_id, purchase_order_no, purchase_order_date, status
         FROM purchasemgmt.purchase_order_register WHERE business_id = $1 AND id = $2`,
      { bind: [businessId, orderId], type: QueryTypes.SELECT },
    );

    if (!header) throw new NotFoundException({ message: 'Purchase order not found', details: { code: 'LINKED_DOCUMENT_NOT_FOUND' } });
    if (header.status !== 'posted') throw new BadRequestException({ message: 'Only posted orders can be billed', details: { code: 'LINKED_DOCUMENT_NOT_POSTED' } });

    const [lines, billed] = await Promise.all([
      this.sequelize.query<{ item_master_id: string; item_child_qty: string } & Row>(
        `SELECT d.item_master_id, d.item_barcode, d.item_child_qty, d.item_child_free_qty, d.item_child_purchase_rate, d.item_child_mrp,
                d.item_child_sales_rate, d.discount_pct, d.item_tax_master_id, im.item_name, h.item_hsn, d.gst_rate, u.item_unit_name
           FROM purchasemgmt.purchase_order_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE d.business_id = $1 AND d.purchase_order_register_id = $2
          ORDER BY d.line_no`,
        { bind: [businessId, orderId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ item_master_id: string; qty: string }>(
        `SELECT d.item_master_id, sum(d.item_child_qty) AS qty
           FROM purchasemgmt.purchase_invoice_register_details d
           JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = d.business_id AND i.id = d.purchase_invoice_register_id
          WHERE i.business_id = $1 AND i.purchase_order_register_id = $2 AND i.status <> 'cancelled'
          GROUP BY d.item_master_id`,
        { bind: [businessId, orderId], type: QueryTypes.SELECT },
      ),
    ]);
    // Already-billed quantity is taken off the PO lines of the same item in order.
    const left = new Map(billed.map((b) => [b.item_master_id, D(b.qty)]));
    const pending = [];

    for (const line of lines) {
      const already = left.get(line.item_master_id) ?? new Decimal(0);
      const take = Decimal.min(already, line.item_child_qty);
      const rest = D(line.item_child_qty).minus(take);

      left.set(line.item_master_id, already.minus(take));
      if (rest.gt(0)) pending.push({ ...line, ordered_qty: line.item_child_qty, item_child_qty: qty(rest) });
    }

    const { status: _status, ...rest } = header;

    return { source: 'order' as const, header: rest, lines: pending };
  }

  private itemRows(businessId: string, supplierId: string | null, locationId: string | null, limit: number, where: string, extra: unknown[]) {
    return this.sequelize.query<PurchaseItemRow>(
      `${ITEM_SELECT} ${where}
       ORDER BY (ls.item_child_purchase_rate IS NULL), im.item_name
       LIMIT $4 OFFSET $5`,
      { bind: [businessId, supplierId, locationId, limit, 0, ...extra], type: QueryTypes.SELECT },
    );
  }
}
