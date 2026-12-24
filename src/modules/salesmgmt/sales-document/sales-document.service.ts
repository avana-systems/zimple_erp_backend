import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService, PostingLocation } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { allocate } from '../sales-scheme/sales-scheme.engine';
import { BuiltLine, CustomerRow, SalesContextService, SalesLineRequest, SalesSettingRow } from './sales-context.service';
import { SALES_DOC_CONFIG, SALES_DOC_EXTRA_COLUMNS, SalesDocConfig, SalesDocType } from './sales-document.config';
import { SalesLineDto, SalesRegisterQueryDto } from './sales-document.dto';
import { addLineDiscount, lineNet, PricedRow } from './sales-pricing.util';
import { computeSalesTotals, SalesTotals } from './sales-tax.util';
import { inRolledBackTransaction } from '../../../common/utils/transaction.util';

type Row = Record<string, unknown>;

/** Something the user should know after a save / post that did not stop it (negative stock, short reservation, credit). */
export type SalesDocWarning = StockWarning | { code: string; message: string; [key: string]: unknown };

/** A document priced in memory (preview) or about to be saved. */
export interface PricedDocument {
  dto: SalesDocumentInput & Row;
  settings: SalesSettingRow;
  location: PostingLocation;
  date: string;
  year: { id: string; fy_label: string };
  customer: CustomerRow | null;
  interState: boolean;
  built: BuiltLine[];
  /** Each line's share of the additional discount (other_discounts). */
  shares: Decimal[];
  totals: SalesTotals;
}

/** GST by rate ("CGST (9%)"), from priced or saved lines. */
export function taxSummary(lines: Row[]) {
  const byRate = new Map<string, Record<string, Decimal>>();

  for (const l of lines) {
    const rate = D(l.item_gst_rate as string).toFixed(2);
    const acc = byRate.get(rate) ?? { taxable_value: D(0), cgst_amount: D(0), sgst_amount: D(0), igst_amount: D(0), cess_amount: D(0) };

    for (const k of Object.keys(acc)) acc[k] = acc[k].plus(l[k] as string);
    byRate.set(rate, acc);
  }

  return [...byRate.entries()]
    .sort(([a], [b]) => D(a).cmp(b))
    .map(([rate, acc]) => ({
      gst_rate: rate,
      cgst_rate: D(rate).div(2).toFixed(2),
      sgst_rate: D(rate).div(2).toFixed(2),
      ...Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, money(v)])),
    }));
}

/** Body of create / replace for any of the four documents (each module's DTO adds its date / extra fields). */
export interface SalesDocumentInput {
  location_master_id: string;
  customer_master_id?: string;
  customer_name?: string;
  sales_agent_master_id?: string;
  other_charges?: string;
  other_discounts?: string;
  comments?: string;
  post?: boolean;
  lines: SalesLineDto[];
}

/**
 * Shared engine for quotations, sales orders, proforma invoices and delivery challans (SRD 3.07-3.14).
 * Draft → post → convert (to the next document as a draft) or bill at the POS → cancel.
 * A sales order reserves stock when it is held (saved as draft) and again when it is posted; posting a delivery
 * challan picks lots and moves stock out.
 */

/** A held (draft) sales order keeps its reservation this many days at most (or to the expected delivery day, if sooner). */
export const HOLD_RESERVATION_DAYS = 3;
export abstract class SalesDocumentService {
  protected abstract readonly type: SalesDocType;

  protected constructor(
    protected readonly sales: SalesContextService,
    protected readonly context: PostingContextService,
    protected readonly posting: StockPostingService,
    protected readonly sequelize: Sequelize,
  ) {}

  protected get cfg(): SalesDocConfig {
    return SALES_DOC_CONFIG[this.type];
  }

  private get table() {
    return `salesmgmt.${this.cfg.table}`;
  }

  // ---------------------------------------------------------------- reads

  list(businessId: string, q: SalesRegisterQueryDto) {
    const { stem } = this.cfg;
    const w = new SqlWhere('h.business_id = $1', businessId)
      .add('h.location_master_id = ?', q.location_master_id)
      .add('h.customer_master_id = ?', q.customer_master_id)
      .add('h.sales_agent_master_id = ?', q.sales_agent_master_id)
      .add('h.status = ?', q.status)
      .add(`h.${stem}_date >= ?::date`, q.from)
      .add(`h.${stem}_date <= ?::date`, q.to)
      .add(`(h.${stem}_num ILIKE ? OR h.customer_name ILIKE ?)`, q.search ? `%${q.search}%` : undefined);

    return sqlPage(
      this.sequelize,
      `SELECT h.id, h.${stem}_num, h.${stem}_date, h.location_master_id, h.customer_master_id, h.customer_name, h.total_amount, h.status,
              h.stock_posted, h.converted_doc_type, h.converted_doc_id, h.source_doc_type, h.source_doc_id
         FROM ${this.table} h WHERE ${w.sql}`,
      w.bind,
      `h.${stem}_date DESC, h.${this.cfg.table}_code DESC`,
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const lines = await this.sequelize.query(
      `SELECT d.*, im.item_name, im.item_print_name, im.item_master_product_code, h.item_hsn, u.item_unit_name FROM ${this.table}_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE d.business_id = $1 AND d.${this.cfg.table}_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...header, lines };
  }

  // ---------------------------------------------------------------- writes

  async create(auth: BusinessAuthUser, dto: SalesDocumentInput) {
    const { id, warnings } = await this.sequelize.transaction(async (t) => {
      const docId = await this.save(auth, null, dto, t);

      return { id: docId, warnings: dto.post ? await this.postInTransaction(auth, docId, t) : await this.holdReservations(auth, docId, t) };
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async replace(auth: BusinessAuthUser, id: string, dto: SalesDocumentInput) {
    const warnings = await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      assertDocumentStatus(header as { status: string }, [DocumentStatus.Draft], 'edit');
      await this.save(auth, header, dto, t);

      return dto.post ? this.postInTransaction(auth, id, t) : this.holdReservations(auth, id, t);
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async post(auth: BusinessAuthUser, id: string) {
    const warnings = await this.sequelize.transaction((t) => this.postInTransaction(auth, id, t));

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const warnings = await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, id, t);

      assertDocumentStatus(h as { status: string }, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');
      await this.assertNotConverted(auth.businessId, h, t);

      await this.beforeCancel(auth, h, t);

      let result: StockWarning[] = [];
      let reopenOrderId: string | null = null;

      // Held and confirmed orders both hold stock.
      if (this.type === 'sales_order') {
        await this.sequelize.query(
          `UPDATE inventorymgmt.stock_reservation SET status = 'released', updated_at = now()
            WHERE business_id = $1 AND source_doc_type = 'sales_order' AND source_doc_id = $2 AND status = 'active'`,
          { bind: [auth.businessId, id], transaction: t },
        );
      }

      if (h.status === 'posted') {
        if (h.stock_posted) {
          ({ warnings: result } = await this.posting.reverseDocument(
            { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'sales_delivery_challan', sourceDocId: id },
            t,
          ));
        }
        // A cancelled delivery challan gives the goods back to the order it delivered (once it is cancelled, below).
        if (this.type === 'sales_delivery_challan') {
          reopenOrderId = await this.sales.rootOrderId(auth.businessId, h.source_doc_type as string | null, h.source_doc_id as string | null, t);
        }
      }

      if (h.source_doc_type && h.source_doc_id) {
        const src = SALES_DOC_CONFIG[h.source_doc_type as SalesDocType];

        await this.sequelize.query(
          `UPDATE salesmgmt.${src.table} SET converted_doc_type = NULL, converted_doc_id = NULL, updated_at = now() WHERE business_id = $1 AND id = $2 AND converted_doc_id = $3`,
          { bind: [auth.businessId, h.source_doc_id, id], transaction: t },
        );
      }

      await this.sequelize.query(
        `UPDATE ${this.table} SET status = 'cancelled', cancelled_at = now(), cancelled_by = $3, cancel_reason = $4, updated_by = $3, updated_at = now(), version = version + 1
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, id, auth.actorId, dto.cancel_reason], transaction: t },
      );
      if (reopenOrderId) await this.sales.reopenOrderReservations(auth.businessId, reopenOrderId, t);

      return result;
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  /** Copies a posted document into a draft of the next type (quotation → order → proforma / challan). */
  async convert(auth: BusinessAuthUser, id: string, to: SalesDocType) {
    if (!this.cfg.convertsTo.includes(to)) {
      throw new BadRequestException({
        message: `${this.cfg.label} cannot be converted to ${SALES_DOC_CONFIG[to].label}`,
        details: { code: 'CONVERSION_NOT_ALLOWED', allowed: this.cfg.convertsTo },
      });
    }

    const target = SALES_DOC_CONFIG[to];
    const newId = await this.sequelize.transaction(async (t) => {
      const h = await this.header(auth.businessId, id, t);

      assertDocumentStatus(h as { status: string }, [DocumentStatus.Posted], 'convert');
      await this.assertNotConverted(auth.businessId, h, t);

      const location = await this.context.location(auth.businessId, h.location_master_id as string, t);
      const date = todayIst();
      const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
      const code = await nextBusinessCode(this.sequelize, t, `salesmgmt.${target.table}`, `${target.table}_code`, auth.businessId);
      const num = await nextDocNo(this.sequelize, t, `salesmgmt.${target.table}`, auth.businessId, year.id, target.prefix, salesDocYear(year.fy_label));
      const common = [
        'location_master_id', 'customer_master_id', 'customer_name', 'customer_gstin', 'place_of_supply', 'is_inter_state', 'price_includes_tax', 'sales_agent_master_id',
        'bill_total', 'discount_total', 'taxable_amount', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'other_charges', 'other_discounts', 'round_off',
        'total_amount', 'comments',
      ];
      const extras = SALES_DOC_EXTRA_COLUMNS[to].filter((c) => SALES_DOC_EXTRA_COLUMNS[this.type].includes(c));
      const cols = [...common, ...extras];
      const [created] = await this.sequelize.query<{ id: string }>(
        `INSERT INTO salesmgmt.${target.table} (business_id, ${target.table}_code, financial_year_id, financial_year, ${target.stem}_num, ${target.stem}_date,
                source_doc_type, source_doc_id, status, created_by, ${cols.join(', ')})
         SELECT business_id, $3, $4, $5, $6, $7::date, $8, id, 'draft', $9, ${cols.join(', ')} FROM ${this.table} WHERE business_id = $1 AND id = $2
         RETURNING id`,
        { bind: [auth.businessId, id, code, year.id, year.fy_label, num, date, this.type, auth.actorId], type: QueryTypes.SELECT, transaction: t },
      );
      const lineCols = [
        'line_no', 'item_master_id', 'item_barcode', 'item_child_barcode_id', 'item_child_barcode', 'item_mrp', 'item_pur_rate', 'item_sale_rate', 'item_qty', 'discount_pct',
        'discount_amount', 'item_tax_master_id', 'item_gst_rate', 'cess_rate', 'taxable_value', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'item_row_total',
      ];

      await this.sequelize.query(
        `INSERT INTO salesmgmt.${target.table}_details (business_id, ${target.table}_id, source_line_id, ${lineCols.join(', ')})
         SELECT business_id, $3, id, ${lineCols.join(', ')} FROM ${this.table}_details WHERE business_id = $1 AND ${this.cfg.table}_id = $2`,
        { bind: [auth.businessId, id, created.id], transaction: t },
      );
      await this.sequelize.query(`UPDATE ${this.table} SET converted_doc_type = $3, converted_doc_id = $4, updated_at = now() WHERE business_id = $1 AND id = $2`, {
        bind: [auth.businessId, id, to, created.id],
        transaction: t,
      });

      return created.id;
    });

    return { converted_doc_type: to, converted_doc_id: newId, label: target.label };
  }

  // ---------------------------------------------------------------- internals

  protected async header(businessId: string, id: string, transaction?: Transaction): Promise<Row> {
    const [row] = await this.sequelize.query<Row>(`SELECT * FROM ${this.table} WHERE business_id = $1 AND id = $2${transaction ? ' FOR UPDATE' : ''}`, {
      bind: [businessId, id],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (!row) throw new NotFoundException({ message: `${this.cfg.label} not found`, details: { code: 'SALES_DOCUMENT_NOT_FOUND' } });

    return row;
  }

  private async assertNotConverted(businessId: string, h: Row, t: Transaction) {
    if (!h.converted_doc_id) return;

    const table = h.converted_doc_type === 'sales_register' ? 'sales_register' : SALES_DOC_CONFIG[h.converted_doc_type as SalesDocType].table;
    const [row] = await this.sequelize.query<{ status: string }>(`SELECT status FROM salesmgmt.${table} WHERE business_id = $1 AND id = $2`, {
      bind: [businessId, h.converted_doc_id],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (row && row.status !== 'cancelled') {
      throw new ConflictException({ message: `${this.cfg.label} is already converted; cancel the converted document first`, details: { code: 'ALREADY_CONVERTED', converted_doc_type: h.converted_doc_type } });
    }
  }

  /** Hook for document-specific defaults (e.g. a quotation's valid_until) before pricing; `dto` may be changed in place. */
  protected applyDefaults(_dto: SalesDocumentInput & Row, _settings: SalesSettingRow, _date: string): void {}

  /** Hook after a create / replace has written the header and lines (same transaction); `existing` is null on create. */
  protected async afterSave(_auth: BusinessAuthUser, _id: string, _existing: Row | null, _dto: SalesDocumentInput & Row, _t: Transaction): Promise<void> {}

  /** Hook before a cancel (header locked, status checked); throw to refuse. */
  protected async beforeCancel(_auth: BusinessAuthUser, _header: Row, _t: Transaction): Promise<void> {}

  /** Hook after a post (same transaction): extra warnings to report. */
  protected async afterPost(_auth: BusinessAuthUser, _header: Row, _t: Transaction): Promise<SalesDocWarning[]> {
    return [];
  }

  /**
   * Prices a document without saving: lines (rates, line discounts, GST), then the additional discount (other_discounts)
   * spread over the lines in proportion to their value before GST — as the POS bill does, so a converted bill shows the
   * same taxable value and total. A line keeps its own discount_pct / discount_amount (the item discount); its taxable
   * value, GST and row total include its share of the additional discount (additional_discount_share).
   */
  protected async price(auth: BusinessAuthUser, input: SalesDocumentInput, t: Transaction): Promise<PricedDocument> {
    const dto = input as SalesDocumentInput & Row;
    const settings = await this.sales.settings(auth.businessId, t);
    const location = await this.context.location(auth.businessId, dto.location_master_id, t);
    const date = (dto[`${this.cfg.stem}_date`] as string | undefined) ?? todayIst();

    this.applyDefaults(dto, settings, date);

    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const customer: CustomerRow | null = dto.customer_master_id ? await this.sales.customer(auth.businessId, dto.customer_master_id, t) : null;

    if (this.cfg.requireCustomer && !customer) throw new BadRequestException({ message: `${this.cfg.label} needs a customer`, details: { code: 'CUSTOMER_REQUIRED' } });

    const interState = this.sales.interState(location, customer);
    const inclusive = settings.price_includes_tax;
    const built = await this.sales.buildLines(dto.lines as SalesLineRequest[], { auth, transaction: t, location, settings, interState, inclusive, allocateLots: false, tierPricing: true });
    const extra = D(dto.other_discounts);

    if (extra.isNegative()) throw new BadRequestException({ message: 'other_discounts cannot be negative', details: { code: 'INVALID_AMOUNT' } });

    const lineTotal = built.reduce((acc, b) => acc.plus(b.tax.item_row_total), D(0));
    const shares = built.map(() => D(0));

    if (extra.gt(0)) {
      await this.sales.assertBillDiscount(auth, extra.toString(), lineTotal.toString(), settings, t);

      const nets = built.map((b) => lineNet(b.row as PricedRow));
      const left = nets.reduce((acc, n) => acc.plus(n), D(0));

      if (extra.gt(left)) throw new BadRequestException({ message: `Discounts (${money(extra)}) exceed the document value (${money(left)})`, details: { code: 'INVALID_AMOUNT' } });

      allocate(extra, nets).forEach((share, i) => {
        if (share.lte(0)) return;

        const row = built[i].row;
        const item = { discount_pct: row.discount_pct, discount_amount: row.discount_amount };

        built[i].tax = addLineDiscount(row as PricedRow, share, inclusive, interState);
        Object.assign(row, item);
        shares[i] = share;
      });
    }

    let totals: SalesTotals;

    try {
      totals = computeSalesTotals(built.map((b) => b.tax), { other_charges: dto.other_charges }, settings.round_off_to);
    } catch (error) {
      throw new BadRequestException({ message: (error as Error).message, details: { code: 'INVALID_AMOUNT' } });
    }

    // discount_total = line (item) discounts only; other_discounts = the additional discount, already inside the lines' taxable value.
    const spread = shares.reduce((acc, x) => acc.plus(x), D(0));

    totals = { ...totals, discount_total: money(D(totals.discount_total).minus(spread)), other_discounts: money(spread) };

    return { dto, settings, location, date, year, customer, interState, built, shares, totals };
  }

  /** Live totals for the entry screen ("Quotation Summary"): priced lines with item name / HSN / unit, totals and GST by rate. Saves nothing. */
  async preview(auth: BusinessAuthUser, input: SalesDocumentInput) {
    return inRolledBackTransaction(this.sequelize, async (t) => {
      const p = await this.price(auth, input, t);
      const ids = [...new Set(p.built.map((b) => b.row.item_master_id as string))];
      const facts = await this.sequelize.query<Row>(
        `SELECT im.id, im.item_name, im.item_print_name, im.item_master_product_code, h.item_hsn, u.item_unit_name
           FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
        { bind: [auth.businessId, ids], type: QueryTypes.SELECT, transaction: t },
      );
      const factOf = new Map(facts.map((f) => [f.id as string, f]));
      const lines = p.built.map((b, i) => {
        const { id: _id, ...fact } = factOf.get(b.row.item_master_id as string) ?? {};

        return { ...b.row, ...fact, gross: b.tax.gross, additional_discount_share: money(p.shares[i]) } as Row;
      });

      return {
        [`${this.cfg.stem}_date`]: p.date,
        ...Object.fromEntries(SALES_DOC_EXTRA_COLUMNS[this.type].map((c) => [c, p.dto[c] ?? null])),
        customer_master_id: p.customer?.id ?? null,
        customer_name: p.customer?.customer_name ?? p.dto.customer_name ?? null,
        customer_gstin: p.customer?.customer_gstin ?? null,
        is_inter_state: p.interState,
        price_includes_tax: p.settings.price_includes_tax,
        financial_year: p.year.fy_label,
        lines,
        totals: p.totals,
        tax_summary: taxSummary(lines),
        item_count: lines.length,
        total_qty: lines.reduce((acc, l) => acc.plus(l.item_qty as string), D(0)).toFixed(3),
      };
    });
  }

  protected async save(auth: BusinessAuthUser, existing: Row | null, input: SalesDocumentInput, t: Transaction): Promise<string> {
    const { stem, table } = this.cfg;
    const { dto, settings, location, date, year, customer, interState, built, totals } = await this.price(auth, input, t);
    const values: Row = {
      location_master_id: location.id,
      financial_year_id: year.id,
      financial_year: year.fy_label,
      [`${stem}_date`]: date,
      customer_master_id: customer?.id ?? null,
      customer_name: customer?.customer_name ?? dto.customer_name ?? null,
      customer_gstin: customer?.customer_gstin ?? null,
      place_of_supply: interState ? customer!.customer_state_code : location.state_code,
      is_inter_state: interState,
      price_includes_tax: settings.price_includes_tax,
      sales_agent_master_id: dto.sales_agent_master_id ?? null,
      comments: dto.comments ?? null,
      ...totals,
    };

    for (const col of SALES_DOC_EXTRA_COLUMNS[this.type]) values[col] = dto[col] ?? null;

    let id: string;

    if (existing) {
      id = existing.id as string;

      const cols = Object.keys(values);

      await this.sequelize.query(
        `UPDATE salesmgmt.${table} SET ${cols.map((c, i) => `${c} = $${i + 3}`).join(', ')}, updated_by = $${cols.length + 3}, updated_at = now(), version = version + 1
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, id, ...cols.map((c) => values[c]), auth.actorId], transaction: t },
      );
      await this.sequelize.query(`DELETE FROM salesmgmt.${table}_details WHERE business_id = $1 AND ${table}_id = $2`, { bind: [auth.businessId, id], transaction: t });
    } else {
      values[`${table}_code`] = await nextBusinessCode(this.sequelize, t, `salesmgmt.${table}`, `${table}_code`, auth.businessId);
      values[`${stem}_num`] = await nextDocNo(this.sequelize, t, `salesmgmt.${table}`, auth.businessId, year.id, this.cfg.prefix, salesDocYear(year.fy_label));

      const cols = Object.keys(values);
      const [row] = await this.sequelize.query<{ id: string }>(
        `INSERT INTO salesmgmt.${table} (business_id, created_by, ${cols.join(', ')}) VALUES ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING id`,
        { bind: [auth.businessId, auth.actorId, ...cols.map((c) => values[c])], type: QueryTypes.SELECT, transaction: t },
      );

      id = row.id;
    }

    await this.insertLines(auth.businessId, id, built.map((b) => b.row), t);
    await this.afterSave(auth, id, existing, dto, t);

    return id;
  }

  private async insertLines(businessId: string, id: string, rows: Row[], t: Transaction) {
    const cols = [
      'line_no', 'item_master_id', 'item_barcode', 'item_child_barcode_id', 'item_child_barcode', 'item_mrp', 'item_pur_rate', 'item_sale_rate', 'item_qty', 'discount_pct',
      'discount_amount', 'item_tax_master_id', 'item_gst_rate', 'cess_rate', 'taxable_value', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'item_row_total', 'source_line_id',
    ];

    for (const row of rows) {
      await this.sequelize.query(
        `INSERT INTO ${this.table}_details (business_id, ${this.cfg.table}_id, ${cols.join(', ')}) VALUES ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')})`,
        { bind: [businessId, id, ...cols.map((c) => row[c] ?? null)], transaction: t },
      );
    }
  }

  protected async postInTransaction(auth: BusinessAuthUser, id: string, t: Transaction): Promise<SalesDocWarning[]> {
    const h = await this.header(auth.businessId, id, t);
    const { stem, table } = this.cfg;

    assertDocumentStatus(h as { status: string }, [DocumentStatus.Draft], 'post');

    const location = await this.context.location(auth.businessId, h.location_master_id as string, t);
    const date = h[`${stem}_date`] as string;

    await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);

    const lines = await this.sequelize.query<Row>(`SELECT * FROM ${this.table}_details WHERE business_id = $1 AND ${table}_id = $2 ORDER BY line_no`, {
      bind: [auth.businessId, id],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (!lines.length) throw new BadRequestException({ message: 'Add at least one line before posting', details: { code: 'NO_LINES' } });

    let warnings: SalesDocWarning[] = [];
    let stockPosted = false;
    let fulfilOrderId: string | null = null;

    if (this.type === 'sales_order') warnings = await this.reserve(auth, h, location.id, lines, false, t);

    if (this.type === 'sales_delivery_challan') {
      // Pick lots now (stock may have changed since the draft), then move stock out.
      const settings = await this.sales.settings(auth.businessId, t);
      const built = await this.sales.buildLines(
        lines.map((l) => ({
          item_master_id: l.item_master_id as string,
          item_child_barcode_id: (l.item_child_barcode_id as string | null) ?? undefined,
          item_qty: l.item_qty as string,
          item_sale_rate: l.item_sale_rate as string,
          discount_pct: l.discount_pct as string,
          item_tax_master_id: (l.item_tax_master_id as string | null) ?? undefined,
          source_line_id: (l.source_line_id as string | null) ?? undefined,
        })),
        { auth, transaction: t, location, settings, interState: !!h.is_inter_state, inclusive: !!h.price_includes_tax, allocateLots: true },
      );

      await this.sequelize.query(`DELETE FROM ${this.table}_details WHERE business_id = $1 AND ${table}_id = $2`, { bind: [auth.businessId, id], transaction: t });
      await this.insertLines(auth.businessId, id, built.map((b) => b.row), t);

      const fresh = await this.sequelize.query<Row>(`SELECT * FROM ${this.table}_details WHERE business_id = $1 AND ${table}_id = $2 ORDER BY line_no`, {
        bind: [auth.businessId, id],
        type: QueryTypes.SELECT,
        transaction: t,
      });
      const movements: StockMovementInput[] = fresh
        .filter((l, i) => built[i].is_stock_tracked && l.item_child_barcode_id)
        .map((l) => ({
          location_master_id: location.id,
          item_master_id: l.item_master_id as string,
          item_child_barcode_id: l.item_child_barcode_id as string,
          qty: D(l.item_qty as string).neg().toString(),
          movement_type: 'delivery_out' as const,
          source_line_id: l.id as string,
        }));

      // Bundles leave stock as their components.
      for (const [i, l] of fresh.entries()) {
        if (!built[i].is_bundle) continue;
        movements.push(...(await this.posting.explodeBundleOut(auth.businessId, location.id, l.item_master_id as string, l.item_qty as string, 'delivery_out', l.id as string, t)));
      }

      const result = await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: date, sourceDocType: 'sales_delivery_challan', sourceDocId: id },
        movements,
        t,
      );

      warnings = result.warnings;
      stockPosted = result.movements.some((m) => m.item_child_barcode_id);

      // The goods the order was holding have now left (counted once the challan is posted, below).
      fulfilOrderId = await this.sales.rootOrderId(auth.businessId, h.source_doc_type as string | null, h.source_doc_id as string | null, t);
    }

    await this.sequelize.query(
      `UPDATE ${this.table} SET status = 'posted', posted_at = now(), posted_by = $3, stock_posted = $4, updated_by = $3, updated_at = now(), version = version + 1
        WHERE business_id = $1 AND id = $2`,
      { bind: [auth.businessId, id, auth.actorId, stockPosted], transaction: t },
    );
    if (fulfilOrderId) await this.sales.fulfilOrderReservations(auth.businessId, fulfilOrderId, t);

    return [...warnings, ...(await this.afterPost(auth, h, t))];
  }

  /**
   * "Stock Reserved on Save" for a held (draft) order: reserves what is free now, so the goods are kept while the
   * order is parked. Lapses at the end of the expected delivery day or HOLD_RESERVATION_DAYS from today, whichever
   * is sooner. Other document types reserve nothing on save.
   */
  protected async holdReservations(auth: BusinessAuthUser, id: string, t: Transaction): Promise<SalesDocWarning[]> {
    if (this.type !== 'sales_order') return [];

    const h = await this.header(auth.businessId, id, t);
    const lines = await this.sequelize.query<Row>(`SELECT * FROM ${this.table}_details WHERE business_id = $1 AND ${this.cfg.table}_id = $2 ORDER BY line_no`, {
      bind: [auth.businessId, id],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    return this.reserve(auth, h, h.location_master_id as string, lines, true, t);
  }

  /**
   * "Stock Reserved": first drops the order's own live reservations (a held order is re-reserved on every save, and
   * again on confirm, since its lines are rewritten and stock may have changed); then each stock-tracked line reserves what is still free at the location (on hand − other active
   * reservations), never more, so availability cannot go negative. A line that cannot be covered in full is a
   * backorder: it reserves the part in stock and is reported as RESERVATION_SHORT. Reservations lapse at the end of
   * the expected delivery date (IST) once confirmed; a hold lapses sooner (see holdReservations). Items are locked one by one in a fixed order so two orders cannot both take
   * the last units.
   */
  private async reserve(auth: BusinessAuthUser, h: Row, locationId: string, lines: Row[], hold: boolean, t: Transaction): Promise<SalesDocWarning[]> {
    const facts = await this.sequelize.query<{ id: string; item_name: string; tracked: boolean }>(
      `SELECT im.id, im.item_name, (it.is_stock_tracked AND im.item_structure <> 'bundle') AS tracked
         FROM inventorymgmt.item_master im JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
        WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
      { bind: [auth.businessId, [...new Set(lines.map((l) => l.item_master_id as string))]], type: QueryTypes.SELECT, transaction: t },
    );
    const factOf = new Map(facts.map((f) => [f.id, f]));
    const trackedIds = [...new Set(lines.map((l) => l.item_master_id as string).filter((i) => factOf.get(i)?.tracked))].sort();

    for (const itemId of trackedIds) {
      await this.sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', { bind: [`reserve:${auth.businessId}:${locationId}:${itemId}`], type: QueryTypes.SELECT, transaction: t });
    }

    // Superseded reservations of this order (its lines are rewritten on every save); cancelled ones stay as 'released'.
    await this.sequelize.query(
      `DELETE FROM inventorymgmt.stock_reservation WHERE business_id = $1 AND source_doc_type = 'sales_order' AND source_doc_id = $2 AND status IN ('active', 'expired')`,
      { bind: [auth.businessId, h.id], transaction: t },
    );

    const delivery = (h.expected_delivery_date as string | null) ?? null;
    const holdLimit = new Date(Date.parse(`${todayIst()}T00:00:00Z`) + HOLD_RESERVATION_DAYS * 86_400_000).toISOString().slice(0, 10);
    // Last day the reservation covers (it lapses at the end of it, IST); null = until billed or cancelled.
    const lastDay = hold ? (delivery && delivery < holdLimit ? delivery : holdLimit) : delivery;
    const avail = await this.sales.availability(auth.businessId, locationId, trackedIds, h.id as string, t);
    const free = new Map(trackedIds.map((i) => [i, Decimal.max(D(avail.get(i)?.available), 0)]));
    const warnings: SalesDocWarning[] = [];

    for (const l of lines) {
      const itemId = l.item_master_id as string;

      if (!factOf.get(itemId)?.tracked) continue;

      const wanted = D(l.item_qty as string);
      const take = Decimal.min(wanted, free.get(itemId)!);

      free.set(itemId, free.get(itemId)!.minus(take));
      if (take.lt(wanted)) {
        warnings.push({
          code: 'RESERVATION_SHORT',
          message: `Line ${l.line_no}: ${factOf.get(itemId)!.item_name} — reserved ${take.toFixed(3)} of ${wanted.toFixed(3)}; ${wanted.minus(take).toFixed(3)} on backorder`,
          line_no: l.line_no,
          item_master_id: itemId,
          ordered_qty: wanted.toFixed(3),
          reserved_qty: take.toFixed(3),
          short_qty: wanted.minus(take).toFixed(3),
        });
      }
      if (take.lte(0)) continue;

      await this.sequelize.query(
        `INSERT INTO inventorymgmt.stock_reservation (business_id, location_master_id, item_master_id, item_child_barcode_id, reserved_qty, source_doc_type, source_doc_id, source_line_id, expires_at, created_by)
         VALUES ($1, $2, $3, $4, $5, 'sales_order', $6, $7, CASE WHEN $8::date IS NULL THEN NULL ELSE (($8::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata') END, $9)`,
        { bind: [auth.businessId, locationId, itemId, l.item_child_barcode_id ?? null, take.toFixed(3), h.id, l.id, lastDay, auth.actorId], transaction: t },
      );
    }

    return warnings;
  }
}
