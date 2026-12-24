import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, money, qty, rate4 } from '../../../common/utils/money.util';
import { inRolledBackTransaction } from '../../../common/utils/transaction.util';
import { AccountsMasterModel } from '../../accounts/accounts-master/accounts-master.model';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService, PostingLocation, PostingYear } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { PurchaseDocumentBaseDto, PurchaseDocumentQueryDto, PurchaseLineBaseDto, PurchaseLotLineBaseDto } from './purchase-document.dto';
import { PurchaseDocConfig } from './purchase-document.interface';
import { PurchaseHeaderBaseModel, PurchaseLineBaseModel } from './purchase-document.model';
import { assertApproved } from '../purchase-approval/purchase-approval.util';
import { findFormula, priceWithFormula } from '../purchase-formula/purchase-formula.util';
import { computeTaxLine, computeTotals, DocumentTotals, PurchaseSettlementSummary, summariseLines, TaxLineResult } from './purchase-tax.util';
import { checkReceiptBatches, receiptDateErrors } from './purchase-batch.util';

type Row = Record<string, unknown>;

/** Static side of a register model, as the engine uses it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RegisterRepo<M> = { findOne(o: any): Promise<M | null>; findAll(o: any): Promise<M[]>; findAndCountAll(o: any): Promise<{ rows: M[]; count: number }>; create(v: any, o: any): Promise<M>; bulkCreate(v: any[], o: any): Promise<M[]>; destroy(o: any): Promise<number> };

/** Everything a register needs while saving a document. */
export interface PurchaseBuildContext {
  auth: BusinessAuthUser;
  transaction: Transaction;
  supplier: AccountsMasterModel;
  location: PostingLocation;
  year: PostingYear;
  docDate: string;
  interState: boolean;
  /** Set when replacing a draft. */
  existingId: string | null;
}

/** A line of the source document (PO line for a challan, challan line for an invoice, invoice line for a return). */
export interface ParentLine {
  id: string;
  header_id: string;
  item_master_id: string;
  item_child_qty: string;
  item_child_free_qty: string;
  item_child_purchase_rate: string;
  item_child_mrp: string | null;
  item_child_sales_rate: string | null;
  discount_pct: string;
  item_tax_master_id: string | null;
  batch_no: string | null;
  mfg_date: string | null;
  expiry_date: string | null;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  /** Source header moved stock for this line. */
  stock_posted: boolean;
}

export interface LinkResult {
  header: Row;
  parentLines: Map<string, ParentLine>;
}

/** How a line moves stock when the document is posted. */
export interface StockPlanLine {
  line: PurchaseLineBaseModel;
  direction: 1 | -1;
}

/** Header + lines as computed from a request, before anything is written. */
export interface ComputedDocument {
  ctx: PurchaseBuildContext;
  links: LinkResult;
  headerRow: Row;
  lineRows: Row[];
  totals: DocumentTotals;
  summary: PurchaseSettlementSummary;
}

/** Body of create / replace: the register's DTO (header fields + lines). */
export type PurchaseDocumentInput = PurchaseDocumentBaseDto & { lines: PurchaseLineBaseDto[] };

export type DocumentDto = PurchaseDocumentBaseDto & { lines: PurchaseLotLineBaseDto[] } & Row;

/**
 * Shared engine for purchase orders, challans, invoices and returns (SRD §3.4, client Purchase*Register).
 *
 * Lifecycle: save as draft (create / PUT replace) → post → cancel. Saving resolves the supplier, the
 * location's state (intra vs inter-state GST), the financial year of the document date, snapshots
 * GST rates per line and computes totals. Posting re-validates and, where the register's rules say so,
 * moves stock through StockPostingService. Cancelling a posted document reverses its stock.
 */
export abstract class PurchaseDocumentService<H extends PurchaseHeaderBaseModel, L extends PurchaseLineBaseModel> {
  protected abstract readonly config: PurchaseDocConfig;
  /** Detail column linking to the source document's line, if this register has one. */
  protected readonly parentLineColumn: string | null = null;
  /** The supplier's own document number must be entered (invoices). */
  protected readonly docNoRequired: boolean = false;

  protected constructor(
    protected readonly headers: RegisterRepo<H>,
    protected readonly lines: RegisterRepo<L>,
    protected readonly accounts: AccountsMasterService,
    protected readonly context: PostingContextService,
    protected readonly posting: StockPostingService,
    protected readonly sequelize: Sequelize,
  ) {}

  // ---- register-specific hooks -------------------------------------------------------------------

  /** Validates header links (e.g. the PO of a challan) and loads the source lines. */
  protected abstract resolveLinks(ctx: PurchaseBuildContext, dto: Row): Promise<LinkResult>;

  /** Extra header columns (expected_date, due_date, …). */
  protected extraHeader(_ctx: PurchaseBuildContext, _dto: Row): Row {
    return {};
  }

  /** Register-specific checks before a document is saved (duplicate bill numbers, return quantities, …). */
  protected async beforeSave(_ctx: PurchaseBuildContext, _header: Row, _lines: Row[]): Promise<void> {}

  /** Lines that move stock on posting, and in which direction. */
  protected async stockPlan(_header: H, _lines: L[], _transaction: Transaction): Promise<StockPlanLine[]> {
    return [];
  }

  /** Re-checks links at posting time (the source must still be posted). */
  protected async assertLinksPostable(_header: H, _transaction: Transaction): Promise<void> {}

  /** Blocks cancelling a document that later documents depend on. */
  protected async assertNoDependents(_header: H, _transaction: Transaction): Promise<void> {}

  /** Runs inside the saving transaction after header and lines are written. */
  protected async afterSave(_ctx: PurchaseBuildContext, _header: H, _dto: Row): Promise<void> {}

  /** Runs inside the posting transaction once the document is posted (payments, …). */
  protected async afterPost(_auth: BusinessAuthUser, _header: H, _transaction: Transaction): Promise<void> {}

  /** Runs inside the cancelling transaction, before the status changes. */
  protected async beforeCancel(_auth: BusinessAuthUser, _header: H, _wasPosted: boolean, _transaction: Transaction): Promise<void> {}

  /** Extra fields of the detail response. */
  protected async detailExtras(_header: H, _lines: L[]): Promise<Row> {
    return {};
  }

  /** Extra fields of a preview (checks the screen shows before saving). */
  protected async previewExtras(_doc: ComputedDocument, _dto: Row): Promise<Row> {
    return {};
  }

  // ---- column names ------------------------------------------------------------------------------

  protected get codeColumn() {
    return `${this.config.reg}_code`;
  }

  protected get noColumn() {
    return `${this.config.doc}_no`;
  }

  protected get dateColumn() {
    return `${this.config.doc}_date`;
  }

  /** GRNs and bills bring new lots in: their batch / expiry are checked. */
  protected get receivesLots() {
    return this.config.kind === 'challan' || this.config.kind === 'invoice';
  }

  protected get fkColumn() {
    return `${this.config.reg}_id`;
  }

  // ---- reads -------------------------------------------------------------------------------------

  async list(businessId: string, query: PurchaseDocumentQueryDto) {
    const where: Row = { business_id: businessId };

    for (const key of ['location_master_id', 'account_master_id', 'financial_year_id', 'status'] as const) {
      if (query[key]) where[key] = query[key];
    }
    if (query.from || query.to) {
      where[this.dateColumn] = { ...(query.from ? { [Op.gte]: query.from } : {}), ...(query.to ? { [Op.lte]: query.to } : {}) };
    }
    if (query.search) where[this.noColumn] = { [Op.iLike]: `%${query.search}%` };

    const { rows, count } = await this.headers.findAndCountAll({
      where: where as WhereOptions,
      order: [[this.dateColumn, 'DESC'], [this.codeColumn, 'DESC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const [lines, [names]] = await Promise.all([
      this.lines.findAll({ where: { business_id: businessId, [this.fkColumn]: id }, order: [['line_no', 'ASC']] }),
      this.sequelize.query<{ supplier_name: string; location_name: string }>(
        `SELECT a.acc_name AS supplier_name, l.location_name
           FROM accounts.accounts_master a, mastercreations.location_master l
          WHERE a.business_id = $1 AND a.id = $2 AND l.business_id = $1 AND l.id = $3`,
        { bind: [businessId, header.account_master_id, header.location_master_id], type: QueryTypes.SELECT },
      ),
    ]);

    const summary = summariseLines(lines.map((l) => l.toJSON() as unknown as Parameters<typeof summariseLines>[0][number]), header.other_discounts);

    return { ...header.toJSON(), ...names, lines, summary, ...(await this.detailExtras(header, lines)) };
  }

  /**
   * Live "Settlement & Terms" for the entry screen: validates and computes the request exactly as saving would
   * (GST per line, totals, round off, tax slabs, units) without writing anything.
   */
  async preview(auth: BusinessAuthUser, input: PurchaseDocumentInput, existingId: string | null = null) {
    const dto = input as unknown as DocumentDto;

    // Writes nothing: rolled back, and re-run if the connection dies (common/utils/transaction.util).
    return inRolledBackTransaction(this.sequelize, async (transaction) => {
      const doc = await this.compute(auth, existingId, dto, transaction);
      const extras = await this.previewExtras(doc, dto);
      const batchChecks = this.receivesLots
        ? await checkReceiptBatches(
            this.sequelize,
            auth.businessId,
            doc.ctx.docDate,
            doc.lineRows.map((r) => ({
              item_master_id: r.item_master_id as string,
              batch_no: r.batch_no as string | null,
              mfg_date: r.mfg_date as string | null,
              expiry_date: r.expiry_date as string | null,
              item_child_mrp: r.item_child_mrp as string | null,
              item_child_barcode_id: (r.item_child_barcode_id as string | null) ?? null,
            })),
            doc.ctx.location.id,
            transaction,
          )
        : [];
      // Errors were already refused by compute(); warnings / info are shown per line.
      const batchWarnings = batchChecks.flatMap((check, index) =>
        check.issues.filter((i) => i.severity !== 'error').map((i) => ({ code: i.code, message: `Line ${index + 1}: ${i.message}`, line_no: index + 1 })),
      );

      return {
        ...doc.headerRow,
        supplier_name: doc.ctx.supplier.acc_name,
        location_name: doc.ctx.location.location_name,
        lines: doc.lineRows.map((row, index) => (batchChecks[index] ? { ...row, batch_status: batchChecks[index].status, shelf_life_days: batchChecks[index].shelf_life_days } : row)),
        summary: doc.summary,
        ...extras,
        ...(this.receivesLots ? { warnings: [...((extras.warnings as unknown[] | undefined) ?? []), ...batchWarnings] } : {}),
      };
    });
  }

  // ---- writes ------------------------------------------------------------------------------------

  async create(auth: BusinessAuthUser, input: PurchaseDocumentInput) {
    const dto = input as unknown as DocumentDto;
    const { id, warnings } = await this.sequelize.transaction(async (transaction) => {
      const header = await this.save(auth, null, dto, transaction);
      const posted = dto.post ? await this.postInTransaction(auth, header.id, transaction, this.serialsOf(dto)) : [];

      return { id: header.id, warnings: posted };
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async replace(auth: BusinessAuthUser, id: string, input: PurchaseDocumentInput) {
    const dto = input as unknown as DocumentDto;
    const warnings = await this.sequelize.transaction(async (transaction) => {
      const existing = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(existing, [DocumentStatus.Draft], 'edit');
      await this.save(auth, existing, dto, transaction);

      return dto.post ? this.postInTransaction(auth, id, transaction, this.serialsOf(dto)) : [];
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async post(auth: BusinessAuthUser, id: string) {
    const warnings = await this.sequelize.transaction((transaction) => this.postInTransaction(auth, id, transaction));

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const warnings = await this.sequelize.transaction(async (transaction) => {
      const header = await this.header(auth.businessId, id, transaction);

      assertDocumentStatus(header, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');

      let result: StockWarning[] = [];

      const wasPosted = header.status === DocumentStatus.Posted;

      if (wasPosted) await this.assertNoDependents(header, transaction);
      await this.beforeCancel(auth, header, wasPosted, transaction);

      if (wasPosted) {

        if (header.stock_posted && this.config.sourceDocType) {
          ({ warnings: result } = await this.posting.reverseDocument(
            { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: this.config.sourceDocType, sourceDocId: id },
            transaction,
          ));
        }
      }

      await header.update(
        { status: DocumentStatus.Cancelled, cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId },
        { transaction },
      );

      return result;
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  // ---- internals ---------------------------------------------------------------------------------

  protected async header(businessId: string, id: string, transaction?: Transaction): Promise<H> {
    const header = await this.headers.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!header) {
      throw new NotFoundException({ message: `${this.config.label} not found`, details: { code: 'PURCHASE_DOCUMENT_NOT_FOUND' } });
    }

    return header;
  }

  protected fail(message: string, code: string, extra: Row = {}): never {
    throw new BadRequestException({ message, details: { code, ...extra } });
  }

  /** Resolves context and links, builds every line and the totals. Writes nothing and generates no numbers. */
  protected async compute(auth: BusinessAuthUser, existingId: string | null, dto: DocumentDto, transaction: Transaction): Promise<ComputedDocument> {
    const supplier = await this.accounts.getSupplier(auth.businessId, dto.account_master_id, transaction);
    const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
    const docDate = dto[this.dateColumn] as string;
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, docDate, transaction);
    const ctx: PurchaseBuildContext = {
      auth,
      transaction,
      supplier,
      location,
      year,
      docDate,
      interState: !!supplier.acc_state_code && supplier.acc_state_code !== location.state_code,
      existingId,
    };

    const links = await this.resolveLinks(ctx, dto);
    const lineRows: Row[] = [];
    const taxes: TaxLineResult[] = [];

    for (const [index, line] of dto.lines.entries()) {
      const { row, tax } = await this.buildLine(ctx, line, index + 1, links.parentLines);

      lineRows.push(row);
      taxes.push(tax);
    }

    let totals;

    try {
      totals = computeTotals(taxes, dto);
    } catch (error) {
      this.fail((error as Error).message, 'INVALID_AMOUNT');
    }

    const typedNo = (dto[this.noColumn] as string | undefined)?.trim() || null;
    const headerRow: Row = {
      location_master_id: location.id,
      financial_year_id: year.id,
      financial_year: year.fy_label,
      [this.noColumn]: typedNo,
      [this.dateColumn]: docDate,
      account_master_id: supplier.id,
      supplier_gstin: supplier.acc_gstin,
      place_of_supply: location.state_code,
      is_inter_state: ctx.interState,
      ...totals,
      remarks: dto.remarks ?? null,
      ...links.header,
      ...this.extraHeader(ctx, dto),
    };
    const summary = summariseLines(lineRows as unknown as Parameters<typeof summariseLines>[0], totals.other_discounts);

    return { ctx, links, headerRow, lineRows, totals, summary };
  }

  private async save(auth: BusinessAuthUser, existing: H | null, dto: DocumentDto, transaction: Transaction): Promise<H> {
    const { ctx, headerRow, lineRows } = await this.compute(auth, existing?.id ?? null, dto, transaction);
    let code: number | null = null;

    if (existing === null) {
      // Takes the business lock, so the generated numbers below are race free.
      code = await nextBusinessCode(this.sequelize, transaction, `purchasemgmt.${this.config.reg}`, this.codeColumn, auth.businessId);
    }

    headerRow[this.noColumn] =
      (headerRow[this.noColumn] as string | null | undefined) || (existing?.get(this.noColumn) as string | null) || (await this.generateNo(ctx));

    await this.beforeSave(ctx, headerRow, lineRows);

    let header: H;

    if (existing) {
      await existing.update({ ...headerRow, updated_by: auth.actorId }, { transaction });
      await this.lines.destroy({ where: { business_id: auth.businessId, [this.fkColumn]: existing.id }, transaction });
      header = existing;
    } else {
      header = await this.headers.create(
        { ...headerRow, business_id: auth.businessId, [this.codeColumn]: code, created_by: auth.actorId },
        { transaction },
      );
    }

    await this.lines.bulkCreate(
      lineRows.map((row) => ({ ...row, business_id: auth.businessId, [this.fkColumn]: header.id })),
      { transaction },
    );
    await this.afterSave(ctx, header, dto);

    return header;
  }

  /** Validates one line, fills it from its source line, snapshots GST and computes amounts. */
  private async buildLine(ctx: PurchaseBuildContext, dto: PurchaseLotLineBaseDto, lineNo: number, parents: Map<string, ParentLine>) {
    const { auth, transaction } = ctx;
    const parentId = this.parentLineColumn ? ((dto as unknown as Row)[this.parentLineColumn] as string | undefined) : undefined;
    const parent = parentId ? parents.get(parentId) : undefined;

    if (parentId && !parent) this.fail(`Line ${lineNo}: source line does not belong to the linked document`, 'SOURCE_LINE_MISMATCH');
    if (parent && parent.item_master_id !== dto.item_master_id) this.fail(`Line ${lineNo}: item differs from the source line`, 'SOURCE_LINE_MISMATCH');

    const [item] = await this.sequelize.query<{ item_tax_master_id: string; is_active: boolean }>(
      'SELECT item_tax_master_id, is_active FROM inventorymgmt.item_master WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, dto.item_master_id], type: QueryTypes.SELECT, transaction },
    );

    if (!item) this.fail(`Line ${lineNo}: item not found`, 'ITEM_NOT_FOUND');
    if (!item.is_active) this.fail(`Line ${lineNo}: item is inactive`, 'INACTIVE_REFERENCE');

    type LotRow = { id: string; item_master_id: string; item_child_barcode: string; item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null };
    let lot: LotRow | null = null;
    const lotId = this.config.hasLot ? dto.item_child_barcode_id ?? (parent?.stock_posted ? parent.item_child_barcode_id : null) : null;

    if (lotId) {
      const [found] = await this.sequelize.query<LotRow>(
        `SELECT id, item_master_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate
           FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, lotId], type: QueryTypes.SELECT, transaction },
      );

      if (!found || found.item_master_id !== dto.item_master_id) this.fail(`Line ${lineNo}: lot does not belong to the item`, 'LOT_ITEM_MISMATCH');
      lot = found;
    }

    const taxMasterId = dto.item_tax_master_id ?? parent?.item_tax_master_id ?? item.item_tax_master_id;
    const [tax] = await this.sequelize.query<{ item_tax_rate: string; item_cess_rate: string }>(
      'SELECT item_tax_rate, item_cess_rate FROM inventorymgmt.item_tax_master WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, taxMasterId], type: QueryTypes.SELECT, transaction },
    );

    if (!tax) this.fail(`Line ${lineNo}: GST slab not found`, 'TAX_NOT_FOUND');

    const rate = dto.item_child_purchase_rate ?? parent?.item_child_purchase_rate ?? lot?.item_child_purchase_rate;

    if (rate === undefined) this.fail(`Line ${lineNo}: item_child_purchase_rate is required`, 'RATE_REQUIRED');
    if (D(dto.item_child_qty).lte(0)) this.fail(`Line ${lineNo}: quantity must be greater than zero`, 'INVALID_QTY');
    if (D(dto.item_child_free_qty).isNegative() || D(rate).isNegative()) this.fail(`Line ${lineNo}: free quantity and rate cannot be negative`, 'INVALID_QTY');

    let amounts: TaxLineResult;

    try {
      amounts = computeTaxLine(
        {
          item_child_qty: dto.item_child_qty,
          item_child_free_qty: dto.item_child_free_qty,
          item_child_purchase_rate: rate,
          discount_pct: dto.discount_pct ?? (dto.discount_amount === undefined ? parent?.discount_pct : undefined),
          discount_amount: dto.discount_amount,
          gst_rate: tax.item_tax_rate,
          cess_rate: tax.item_cess_rate,
        },
        ctx.interState,
      );
    } catch (error) {
      this.fail(`Line ${lineNo}: ${(error as Error).message}`, 'INVALID_DISCOUNT');
    }

    const optionalMoney = (v: string | null | undefined) => (v === undefined || v === null || v === '' ? null : money(v));
    let mrpValue = dto.item_child_mrp ?? parent?.item_child_mrp ?? lot?.item_child_mrp;
    let saleValue = dto.item_child_sales_rate ?? parent?.item_child_sales_rate ?? lot?.item_child_sales_rate;

    // Receipts without a sale rate are priced by the matching purchase formula (SRD 4.11).
    if (!saleValue && !lot && (this.config.kind === 'challan' || this.config.kind === 'invoice')) {
      const rule = await findFormula(this.sequelize, auth.businessId, dto.item_master_id, transaction);
      const units = D(dto.item_child_qty).plus(dto.item_child_free_qty ?? 0);
      const priced = rule
        ? priceWithFormula(rule, { purchase_rate: rate, landed_cost: units.isZero() ? rate : D(amounts.taxable_value).div(units).toFixed(4), mrp: mrpValue ?? null })
        : null;

      if (priced) {
        saleValue = priced.item_child_sales_rate;
        mrpValue = mrpValue ?? priced.item_child_mrp;
      }
    }
    const row: Row = {
      line_no: lineNo,
      item_master_id: dto.item_master_id,
      item_barcode: dto.item_barcode ?? null,
      item_child_qty: qty(dto.item_child_qty),
      item_child_free_qty: qty(dto.item_child_free_qty ?? 0),
      item_child_purchase_rate: rate4(rate),
      item_child_mrp: optionalMoney(mrpValue),
      item_child_sales_rate: optionalMoney(saleValue),
      discount_pct: amounts.discount_pct,
      discount_amount: amounts.discount_amount,
      item_tax_master_id: taxMasterId,
      gst_rate: D(tax.item_tax_rate).toFixed(4),
      cess_rate: D(tax.item_cess_rate).toFixed(4),
      taxable_value: amounts.taxable_value,
      cgst_amount: amounts.cgst_amount,
      sgst_amount: amounts.sgst_amount,
      igst_amount: amounts.igst_amount,
      cess_amount: amounts.cess_amount,
      line_total: amounts.line_total,
      batch_no: dto.batch_no ?? parent?.batch_no ?? null,
      mfg_date: dto.mfg_date ?? parent?.mfg_date ?? null,
      expiry_date: dto.expiry_date ?? parent?.expiry_date ?? null,
    };

    // A new lot must have possible dates and must not arrive expired (an existing lot keeps its own).
    if (this.receivesLots && !lot) {
      const [error] = receiptDateErrors({ mfg_date: row.mfg_date as string | null, expiry_date: row.expiry_date as string | null }, ctx.docDate);

      if (error) this.fail(`Line ${lineNo}: ${error.message}`, error.code);
    }

    if (this.parentLineColumn) row[this.parentLineColumn] = parentId ?? null;
    if (this.config.hasLot) {
      row.item_child_barcode_id = lot?.id ?? null;
      row.item_child_barcode = lot?.item_child_barcode ?? null;
      row.is_consignment = dto.is_consignment ?? false;
    }

    return { row, tax: amounts };
  }

  /** Serial numbers sent with the lines, by line number (used when posting in the same request). */
  private serialsOf(dto: DocumentDto): Record<number, string[]> {
    return Object.fromEntries(dto.lines.map((l, i) => [i + 1, l.serial_numbers ?? []]));
  }

  private async postInTransaction(auth: BusinessAuthUser, id: string, transaction: Transaction, serials: Record<number, string[]> = {}): Promise<StockWarning[]> {
    const header = await this.header(auth.businessId, id, transaction);

    assertDocumentStatus(header, [DocumentStatus.Draft], 'post');

    const location = await this.context.location(auth.businessId, header.location_master_id, transaction);
    const docDate = header.get(this.dateColumn) as string;

    await this.context.yearFor(auth.businessId, location.legal_entity_master_id, docDate, transaction);
    await this.accounts.getSupplier(auth.businessId, header.account_master_id, transaction);
    await this.assertLinksPostable(header, transaction);

    if (this.config.kind === 'order' || this.config.kind === 'invoice') {
      await assertApproved(this.sequelize, auth.businessId, `purchase_${this.config.kind}`, id, header.net_amount, transaction);
    }

    const lines = await this.lines.findAll({ where: { business_id: auth.businessId, [this.fkColumn]: id }, order: [['line_no', 'ASC']], transaction });

    if (!lines.length) this.fail('Add at least one line before posting', 'NO_LINES');

    const plan = await this.stockPlan(header, lines, transaction);
    let warnings: StockWarning[] = [];
    let stockPosted = false;

    // Name the line when a tracked item is missing its batch / expiry (stock posting would refuse it without one).
    const newLots = plan.filter(({ line, direction }) => direction > 0 && !line.get('item_child_barcode_id'));

    if (newLots.length) {
      const flags = await this.sequelize.query<{ id: string; item_name: string; item_is_batch_tracked: boolean; item_is_expiry_tracked: boolean }>(
        'SELECT id, item_name, item_is_batch_tracked, item_is_expiry_tracked FROM inventorymgmt.item_master WHERE business_id = $1 AND id = ANY($2::uuid[])',
        { bind: [auth.businessId, [...new Set(newLots.map(({ line }) => line.item_master_id))]], type: QueryTypes.SELECT, transaction },
      );
      const byId = new Map(flags.map((f) => [f.id, f]));

      for (const { line } of newLots) {
        const item = byId.get(line.item_master_id);

        if (item?.item_is_batch_tracked && !line.batch_no) this.fail(`Line ${line.line_no}: batch number is required for ${item.item_name}`, 'BATCH_REQUIRED', { line_no: line.line_no });
        if (item?.item_is_expiry_tracked && !line.expiry_date) this.fail(`Line ${line.line_no}: expiry date is required for ${item.item_name}`, 'EXPIRY_REQUIRED', { line_no: line.line_no });
      }
    }

    if (plan.length && this.config.sourceDocType) {
      const inputs: StockMovementInput[] = plan.map(({ line, direction }) => {
        const units = D(line.item_child_qty).plus(line.item_child_free_qty);
        const lotId = (line.get('item_child_barcode_id') as string | null) ?? null;

        if (direction < 0 && !lotId) this.fail(`Line ${line.line_no}: a lot (item_child_barcode_id) is required to return stock`, 'LOT_REQUIRED');

        return {
          location_master_id: header.location_master_id,
          item_master_id: line.item_master_id,
          item_child_barcode_id: lotId,
          lot: lotId
            ? undefined
            : {
                // Landed cost per unit: taxable value spread over paid + free quantity.
                item_child_purchase_rate: units.isZero() ? line.item_child_purchase_rate : D(line.taxable_value).div(units).toFixed(4),
                item_child_mrp: line.item_child_mrp,
                item_child_sales_rate: line.item_child_sales_rate,
                batch_no: line.batch_no,
                mfg_date: line.mfg_date,
                expiry_date: line.expiry_date,
                accounts_master_id: header.account_master_id,
                is_consignment: !!line.get('is_consignment'),
              },
          qty: direction > 0 ? units.toString() : units.neg().toString(),
          movement_type: direction > 0 ? 'purchase_receipt' : 'purchase_return',
          source_line_id: line.id,
          serial_numbers: serials[line.line_no] ?? [],
        };
      });

      const result = await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: docDate, sourceDocType: this.config.sourceDocType, sourceDocId: id },
        inputs,
        transaction,
      );

      warnings = result.warnings;

      for (const moved of result.movements) {
        if (!moved.item_child_barcode_id) continue;
        stockPosted = true;

        const line = lines.find((l) => l.id === moved.source_line_id);

        if (line && this.config.hasLot) {
          await line.update({ item_child_barcode_id: moved.item_child_barcode_id, item_child_barcode: moved.item_child_barcode }, { transaction });
        }
      }
    }

    await header.update(
      { status: DocumentStatus.Posted, stock_posted: stockPosted, posted_at: new Date(), posted_by: auth.actorId, updated_by: auth.actorId },
      { transaction },
    );
    await this.afterPost(auth, header, transaction);

    return warnings;
  }

  /** e.g. PO/2026-27/00001 — running per register and financial year. */
  protected async generateNo(ctx: PurchaseBuildContext): Promise<string> {
    if (this.docNoRequired) this.fail(`${this.noColumn} (the supplier's document number) is required`, 'DOC_NO_REQUIRED');

    const [{ next }] = await this.sequelize.query<{ next: number }>(
      `SELECT count(*)::int + 1 AS next FROM purchasemgmt.${this.config.reg} WHERE business_id = $1 AND financial_year_id = $2`,
      { bind: [ctx.auth.businessId, ctx.year.id], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    return `${this.config.numberPrefix}/${ctx.year.fy_label}/${String(next).padStart(5, '0')}`;
  }

  /**
   * Number the next new document of the year will get from generateNo, not reserved ("PO/2026-27/00042 (Draft)").
   * Same count as generateNo, so it can move on if another document is saved first.
   */
  async peekNo(businessId: string, financialYearId: string, fyLabel: string): Promise<string> {
    const [{ next }] = await this.sequelize.query<{ next: number }>(
      `SELECT count(*)::int + 1 AS next FROM purchasemgmt.${this.config.reg} WHERE business_id = $1 AND financial_year_id = $2`,
      { bind: [businessId, financialYearId], type: QueryTypes.SELECT },
    );

    return `${this.config.numberPrefix}/${fyLabel}/${String(next).padStart(5, '0')}`;
  }

  /** Loads a posted source document of the same supplier for linking. */
  protected async linkedHeader(ctx: PurchaseBuildContext, reg: string, id: string, label: string) {
    const [row] = await this.sequelize.query<{ id: string; status: string; account_master_id: string; location_master_id: string; stock_posted: boolean } & Row>(
      `SELECT * FROM purchasemgmt.${reg} WHERE business_id = $1 AND id = $2`,
      { bind: [ctx.auth.businessId, id], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    if (!row) this.fail(`${label} not found`, 'LINKED_DOCUMENT_NOT_FOUND');
    if (row.status !== DocumentStatus.Posted) this.fail(`${label} must be posted before it can be linked`, 'LINKED_DOCUMENT_NOT_POSTED');
    if (row.account_master_id !== ctx.supplier.id) this.fail(`${label} belongs to another supplier`, 'LINKED_SUPPLIER_MISMATCH');

    return row;
  }

  /** Lines of a source register as ParentLine, keyed by id. */
  protected async parentLinesOf(ctx: PurchaseBuildContext, reg: string, headerId: string, stockPosted: boolean, hasLot: boolean): Promise<Map<string, ParentLine>> {
    const rows = await this.sequelize.query<ParentLine>(
      `SELECT id, ${reg}_id AS header_id, item_master_id, item_child_qty, item_child_free_qty, item_child_purchase_rate, item_child_mrp,
              item_child_sales_rate, discount_pct, item_tax_master_id, batch_no, mfg_date, expiry_date,
              ${hasLot ? 'item_child_barcode_id, item_child_barcode' : 'NULL::uuid AS item_child_barcode_id, NULL::text AS item_child_barcode'}
         FROM purchasemgmt.${reg}_details WHERE business_id = $1 AND ${reg}_id = $2`,
      { bind: [ctx.auth.businessId, headerId], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    return new Map(rows.map((r) => [r.id, { ...r, stock_posted: stockPosted }]));
  }

  /** 409 when a non-cancelled document of `reg` points at this one through `column`. */
  protected async assertNotReferenced(header: H, reg: string, column: string, label: string, transaction: Transaction) {
    const [row] = await this.sequelize.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM purchasemgmt.${reg} WHERE business_id = $1 AND ${column} = $2 AND status <> 'cancelled'`,
      { bind: [header.business_id, header.id], type: QueryTypes.SELECT, transaction },
    );

    if (row.n > 0) {
      throw new ConflictException({ message: `Cancel the linked ${label} first`, details: { code: 'DOCUMENT_HAS_DEPENDENTS', dependents: row.n } });
    }
  }
}
