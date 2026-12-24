import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextSeriesNo, peekSeriesNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { PurchaseBillPendingService } from '../purchase-bill-pending/purchase-bill-pending.service';
import {
  ComputedDocument,
  LinkResult,
  PurchaseBuildContext,
  PurchaseDocumentService,
  RegisterRepo,
  StockPlanLine,
} from '../purchase-document/purchase-document.service';
import { applyOrderPriceTiers } from '../purchase-order-register/purchase-order-tiers.util';
import { SupplierPaymentService } from '../supplier-payment/supplier-payment.service';
import { PreviewPurchaseInvoiceRegisterDto } from './purchase-invoice-register.dto';
import { PURCHASE_ENTRY_NO_PREFIX, PURCHASE_INVOICE_REGISTER_CONFIG, PurchasePaymentMode } from './purchase-invoice-register.interface';
import { PurchaseInvoiceRegisterDetailsModel, PurchaseInvoiceRegisterModel } from './purchase-invoice-register.model';
import { MatchLine, PurchaseMatchService } from './purchase-match.service';

type Row = Record<string, unknown>;

/** Name of an owner or employee whose id is bind parameter `param` (created_by / posted_by hold either; $1 is the business). */
const actorNameSql = (param: string) => `SELECT trim(n.first_name || ' ' || coalesce(n.last_name, '')) FROM (
    SELECT first_name, last_name FROM mastercreations.owner_master WHERE id = ${param}
    UNION ALL
    SELECT first_name, last_name FROM mastercreations.employee_master WHERE business_id = $1 AND id = ${param}) n LIMIT 1`;

/** Header fields of the entry screen copied from the request as they are (null when not sent). */
const PASS_THROUGH = [
  'mode_of_payment_id',
  'payment_reference_no',
  'cheque_date',
  'eway_bill_no',
  'eway_bill_date',
  'supplier_irn',
  'supplier_ack_no',
  'transporter_name',
  'counter_master_id',
] as const;

/**
 * Purchase invoices / supplier bills (SRD §3.4 C).
 *  - The supplier's bill number is required and unique per supplier and financial year (until cancelled).
 *  - A challan can be billed by one live invoice. Lines copied from a challan that already moved stock
 *    take over its lot and do not move stock again; every other line is received on posting.
 *  - Due date defaults to bill date + the supplier's credit days.
 *  - Our own number (purchase_entry_no, PINV/<FY>/<n>) is given on first save.
 *  - Payment terms: credit bills fall due; bank / cheque bills record a supplier payment for the net amount on posting;
 *    advance_adjust settles the bill from the supplier's unallocated payments on posting. Cancelling a bill cancels
 *    the payment recorded with it and releases other allocations (they become advances again).
 */
@Injectable()
export class PurchaseInvoiceRegisterService extends PurchaseDocumentService<PurchaseInvoiceRegisterModel, PurchaseInvoiceRegisterDetailsModel> {
  protected readonly config = PURCHASE_INVOICE_REGISTER_CONFIG;
  protected readonly parentLineColumn = 'purchase_challan_register_details_id';
  protected readonly docNoRequired = true;

  constructor(
    @InjectModel(PurchaseInvoiceRegisterModel) headers: typeof PurchaseInvoiceRegisterModel,
    @InjectModel(PurchaseInvoiceRegisterDetailsModel) lines: typeof PurchaseInvoiceRegisterDetailsModel,
    accounts: AccountsMasterService,
    context: PostingContextService,
    posting: StockPostingService,
    sequelize: Sequelize,
    private readonly payments: SupplierPaymentService,
    private readonly match: PurchaseMatchService,
    private readonly held: PurchaseBillPendingService,
  ) {
    super(headers as unknown as RegisterRepo<PurchaseInvoiceRegisterModel>, lines as unknown as RegisterRepo<PurchaseInvoiceRegisterDetailsModel>, accounts, context, posting, sequelize);
  }

  protected async resolveLinks(ctx: PurchaseBuildContext, dto: Record<string, unknown>): Promise<LinkResult> {
    const challanId = dto.purchase_challan_register_id as string | undefined;
    let orderId = (dto.purchase_order_register_id as string | undefined) ?? null;
    let parentLines: LinkResult['parentLines'] = new Map();

    if (challanId) {
      const challan = await this.linkedHeader(ctx, 'purchase_challan_register', challanId, 'Purchase challan');
      const [billed] = await this.sequelize.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM purchasemgmt.purchase_invoice_register
          WHERE business_id = $1 AND purchase_challan_register_id = $2 AND status <> 'cancelled' AND id IS DISTINCT FROM $3::uuid`,
        { bind: [ctx.auth.businessId, challanId, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );

      if (billed.n > 0) throw new ConflictException({ message: 'This challan is already billed by another invoice', details: { code: 'CHALLAN_ALREADY_BILLED' } });

      orderId = orderId ?? (challan.purchase_order_register_id as string | null);
      parentLines = await this.parentLinesOf(ctx, 'purchase_challan_register', challanId, challan.stock_posted, true);
    }
    if (orderId) await this.linkedHeader(ctx, 'purchase_order_register', orderId, 'Purchase order');

    return { header: { purchase_challan_register_id: challanId ?? null, purchase_order_register_id: orderId }, parentLines };
  }

  protected extraHeader(ctx: PurchaseBuildContext, dto: Record<string, unknown>) {
    const due = new Date(`${ctx.docDate}T00:00:00Z`);

    due.setUTCDate(due.getUTCDate() + (ctx.supplier.acc_cred_period ?? 0));

    const extra: Row = {
      due_date: (dto.due_date as string | undefined) ?? due.toISOString().slice(0, 10),
      payment_mode: (dto.payment_mode as PurchasePaymentMode | undefined) ?? 'credit',
      vehicle_no: (dto.vehicle_no as string | undefined)?.replace(/[\s-]/g, '').toUpperCase() || null,
    };

    for (const key of PASS_THROUGH) extra[key] = (dto[key] as string | undefined) ?? null;
    if (extra.supplier_irn) extra.supplier_irn = (extra.supplier_irn as string).toLowerCase();

    return extra;
  }

  /** Payment-terms and transport fields that must agree with each other. */
  private async checkTerms(ctx: PurchaseBuildContext, header: Row) {
    const mode = header.payment_mode as PurchasePaymentMode;

    if (mode === 'cheque' && !header.payment_reference_no) this.fail('Cheque number (payment_reference_no) is required for cheque bills', 'CHEQUE_NO_REQUIRED');
    if (mode !== 'bank' && mode !== 'cheque' && (header.mode_of_payment_id || header.cheque_date)) {
      this.fail('mode_of_payment_id and cheque_date apply only to bank / cheque bills', 'PAYMENT_FIELDS_NOT_APPLICABLE');
    }
    if (header.eway_bill_date && (header.eway_bill_date as string) > [todayIst(), ctx.docDate].sort()[1]) this.fail('E-way bill date cannot be in the future', 'INVALID_EWAY_BILL_DATE');
    if (header.eway_bill_date && !header.eway_bill_no) this.fail('eway_bill_no is required with eway_bill_date', 'EWAY_BILL_NO_REQUIRED');
    if (header.counter_master_id) {
      const [counter] = await this.sequelize.query<{ is_active: boolean; location_master_id: string }>(
        'SELECT is_active, location_master_id FROM salesmgmt.counter_master WHERE business_id = $1 AND id = $2',
        { bind: [ctx.auth.businessId, header.counter_master_id], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );

      if (!counter) this.fail('Counter not found', 'COUNTER_NOT_FOUND');
      if (!counter.is_active) this.fail('Counter is inactive', 'INACTIVE_REFERENCE');
      if (counter.location_master_id !== ctx.location.id) this.fail('Counter belongs to another location', 'COUNTER_LOCATION_MISMATCH');
    }
    if (header.mode_of_payment_id) {
      const [mop] = await this.sequelize.query<{ is_active: boolean }>('SELECT is_active FROM accounts.mode_of_payment WHERE business_id = $1 AND id = $2', {
        bind: [ctx.auth.businessId, header.mode_of_payment_id],
        type: QueryTypes.SELECT,
        transaction: ctx.transaction,
      });

      if (!mop) this.fail('Mode of payment not found', 'MODE_OF_PAYMENT_NOT_FOUND');
      if (!mop.is_active) this.fail('Mode of payment is inactive', 'INACTIVE_REFERENCE');
    }
  }

  /** Bill of this supplier already entered for the year (live, not this one). */
  private async duplicateOf(ctx: PurchaseBuildContext, invoiceNo: string | null | undefined) {
    if (!invoiceNo) return null;

    const [duplicate] = await this.sequelize.query<{ id: string; purchase_entry_no: string | null }>(
      `SELECT id, purchase_entry_no FROM purchasemgmt.purchase_invoice_register
        WHERE business_id = $1 AND account_master_id = $2 AND financial_year_id = $3 AND purchase_invoice_no = $4
          AND status <> 'cancelled' AND id IS DISTINCT FROM $5::uuid`,
      { bind: [ctx.auth.businessId, ctx.supplier.id, ctx.year.id, invoiceNo, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
    );

    return duplicate ?? null;
  }

  protected async beforeSave(ctx: PurchaseBuildContext, header: Record<string, unknown>) {
    if (header.due_date && (header.due_date as string) < ctx.docDate) this.fail('Due date cannot be before the bill date', 'INVALID_DUE_DATE');
    await this.checkTerms(ctx, header);

    const duplicate = await this.duplicateOf(ctx, header.purchase_invoice_no as string);

    if (duplicate) {
      throw new ConflictException({
        message: `Bill ${header.purchase_invoice_no as string} of this supplier is already entered for ${ctx.year.fy_label}`,
        details: { code: 'DUPLICATE_SUPPLIER_BILL', purchase_invoice_register_id: duplicate.id },
      });
    }

    // Our own number: given on first save, and again only if a draft moves to another financial year.
    const [current] = ctx.existingId
      ? await this.sequelize.query<{ purchase_entry_no: string | null; financial_year_id: string }>(
          'SELECT purchase_entry_no, financial_year_id FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND id = $2',
          { bind: [ctx.auth.businessId, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
        )
      : [null];

    if (!current?.purchase_entry_no || current.financial_year_id !== ctx.year.id) {
      header.purchase_entry_no = await nextSeriesNo(this.sequelize, ctx.transaction, this.entryNoSeries(ctx.auth.businessId, ctx.year.fy_label));
    }
  }

  private entryNoSeries(businessId: string, fyLabel: string) {
    return { table: 'purchasemgmt.purchase_invoice_register' as const, column: 'purchase_entry_no', businessId, prefix: PURCHASE_ENTRY_NO_PREFIX, fyLabel };
  }

  /** Number the next new bill of the year will get, not reserved ("BILL NO: PINV/24-25/0895 (Draft)"). */
  peekEntryNo(businessId: string, fyLabel: string) {
    return peekSeriesNo(this.sequelize, this.entryNoSeries(businessId, fyLabel));
  }

  protected async afterSave(ctx: PurchaseBuildContext, _header: PurchaseInvoiceRegisterModel, dto: Row) {
    if (dto.pending_bill_ref) await this.held.discard(ctx.auth.businessId, dto.pending_bill_ref as string, ctx.transaction);
  }

  /** Bank / cheque: pay the bill now. Advance adjust: settle it from unallocated payments. */
  protected async afterPost(auth: BusinessAuthUser, header: PurchaseInvoiceRegisterModel, transaction: Transaction) {
    // Billed against an order without a GRN first: apply the order's planned selling tiers now (applied once per order line).
    if (header.purchase_order_register_id) {
      const items = await this.sequelize.query<{ item_master_id: string }>(
        'SELECT DISTINCT item_master_id FROM purchasemgmt.purchase_invoice_register_details WHERE business_id = $1 AND purchase_invoice_register_id = $2',
        { bind: [header.business_id, header.id], type: QueryTypes.SELECT, transaction },
      );

      await applyOrderPriceTiers(this.sequelize, auth, header.purchase_order_register_id, items.map((i) => i.item_master_id), transaction);
    }

    if (D(header.net_amount).lte(0)) return;

    if (header.payment_mode === 'bank' || header.payment_mode === 'cheque') {
      const paymentId = await this.payments.createInTransaction(
        auth,
        {
          account_master_id: header.account_master_id,
          location_master_id: header.location_master_id,
          payment_date: header.cheque_date ?? header.purchase_invoice_date,
          amount: header.net_amount,
          mode_of_payment_id: header.mode_of_payment_id ?? undefined,
          reference_no: header.payment_reference_no ?? undefined,
          remarks: `Paid with purchase bill ${header.purchase_entry_no ?? ''} (supplier bill ${header.purchase_invoice_no ?? ''})`.trim(),
          allocations: [{ purchase_invoice_register_id: header.id, amount: header.net_amount }],
        },
        transaction,
      );

      await header.update({ supplier_payment_id: paymentId }, { transaction });
    } else if (header.payment_mode === 'advance_adjust') {
      await this.payments.adjustAdvances(auth.businessId, header.account_master_id, header.id, header.net_amount, transaction);
    }
  }

  protected async beforeCancel(auth: BusinessAuthUser, header: PurchaseInvoiceRegisterModel, wasPosted: boolean, transaction: Transaction) {
    if (!wasPosted) return;

    await this.payments.releaseInvoice(auth.businessId, header.id, transaction);

    if (header.supplier_payment_id) {
      await this.sequelize.query(
        `UPDATE purchasemgmt.supplier_payment
            SET status = 'cancelled', cancelled_at = now(), cancelled_by = $3, cancel_reason = $4, updated_by = $3, updated_at = now()
          WHERE business_id = $1 AND id = $2 AND status = 'posted'`,
        { bind: [auth.businessId, header.supplier_payment_id, auth.actorId, `Purchase bill ${header.purchase_entry_no ?? header.id} cancelled`], transaction },
      );
    }
  }

  protected async detailExtras(header: PurchaseInvoiceRegisterModel, lines: PurchaseInvoiceRegisterDetailsModel[]): Promise<Row> {
    const threeWay = await this.match.threeWay(
      header.business_id,
      header.purchase_order_register_id,
      header.purchase_challan_register_id,
      lines.map((l) => ({ item_master_id: l.item_master_id, item_child_qty: l.item_child_qty, taxable_value: l.taxable_value })),
    );
    const [settlement] =
      header.status === 'posted'
        ? await this.sequelize.query<{ paid: string; returned: string }>(
            `SELECT COALESCE((SELECT sum(al.amount) FROM purchasemgmt.supplier_payment_allocation al
                               JOIN purchasemgmt.supplier_payment p ON p.business_id = al.business_id AND p.id = al.supplier_payment_id
                              WHERE al.business_id = $1 AND al.purchase_invoice_register_id = $2 AND p.status = 'posted'), 0) AS paid,
                    COALESCE((SELECT sum(r.net_amount) FROM purchasemgmt.purchase_returns_register r
                              WHERE r.business_id = $1 AND r.purchase_invoice_register_id = $2 AND r.status = 'posted'), 0) AS returned`,
            { bind: [header.business_id, header.id], type: QueryTypes.SELECT },
          )
        : [null];

    const [people] = await this.sequelize.query<{ counter_name: string | null; created_by_name: string | null; posted_by_name: string | null }>(
      `SELECT (SELECT counter_name FROM salesmgmt.counter_master WHERE business_id = $1 AND id = $2::uuid) AS counter_name,
              (${actorNameSql('$3::uuid')}) AS created_by_name,
              (${actorNameSql('$4::uuid')}) AS posted_by_name`,
      { bind: [header.business_id, header.counter_master_id, header.created_by ?? null, header.posted_by ?? null], type: QueryTypes.SELECT },
    );

    return {
      ...people,
      three_way_match: threeWay,
      settlement: settlement
        ? { paid: money(settlement.paid), returned: money(settlement.returned), outstanding: money(D(header.net_amount).minus(settlement.paid).minus(settlement.returned)) }
        : null,
    };
  }

  /** Checks shown before saving: duplicate supplier bill, credit limit, available advances, 3-way match. */
  protected async previewExtras(doc: ComputedDocument): Promise<Row> {
    const { ctx, headerRow, lineRows, totals } = doc;
    const warnings: { code: string; message: string }[] = [];
    const duplicate = await this.duplicateOf(ctx, headerRow.purchase_invoice_no as string | null);

    if (duplicate) {
      warnings.push({ code: 'DUPLICATE_SUPPLIER_BILL', message: `Bill ${headerRow.purchase_invoice_no as string} is already entered as ${duplicate.purchase_entry_no ?? duplicate.id}` });
    }
    if (!headerRow.purchase_invoice_no) warnings.push({ code: 'DOC_NO_REQUIRED', message: "Enter the supplier's bill number before saving" });

    if (ctx.supplier.acc_cred_limit && D(ctx.supplier.acc_cred_limit).gt(0) && (headerRow.payment_mode ?? 'credit') === 'credit') {
      const [ledger] = await this.sequelize.query<{ balance: string }>(
        `SELECT (CASE WHEN a.acc_opp_bal_type = 'Dr' THEN -a.acc_opp_bal ELSE a.acc_opp_bal END)
              + COALESCE((SELECT sum(net_amount) FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted' AND id IS DISTINCT FROM $3::uuid), 0)
              - COALESCE((SELECT sum(net_amount) FROM purchasemgmt.purchase_returns_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'), 0)
              - COALESCE((SELECT sum(amount) FROM purchasemgmt.supplier_payment WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'), 0) AS balance
           FROM accounts.accounts_master a WHERE a.business_id = $1 AND a.id = $2`,
        { bind: [ctx.auth.businessId, ctx.supplier.id, ctx.existingId], type: QueryTypes.SELECT, transaction: ctx.transaction },
      );
      const projected = D(ledger?.balance).plus(totals.net_amount);

      if (projected.gt(ctx.supplier.acc_cred_limit)) {
        warnings.push({ code: 'CREDIT_LIMIT_EXCEEDED', message: `Payable after this bill ₹${money(projected)} exceeds the supplier credit limit ₹${money(ctx.supplier.acc_cred_limit)}` });
      }
    }

    let advanceAvailable: string | null = null;

    if (headerRow.payment_mode === 'advance_adjust') {
      const advances = await this.payments.advances(ctx.auth.businessId, ctx.supplier.id, ctx.transaction);

      advanceAvailable = money(advances.reduce((acc, a) => acc.plus(a.available), D(0)));
      if (D(advanceAvailable).lt(totals.net_amount)) {
        warnings.push({ code: 'ADVANCE_SHORT', message: `Advances ₹${advanceAvailable} cover only part of ₹${totals.net_amount}; the rest stays payable` });
      }
    }

    const threeWay = await this.match.threeWay(
      ctx.auth.businessId,
      (doc.links.header.purchase_order_register_id as string | null) ?? null,
      (doc.links.header.purchase_challan_register_id as string | null) ?? null,
      lineRows as unknown as MatchLine[],
      undefined,
      ctx.transaction,
    );

    if (threeWay.passed === false) warnings.push({ code: 'THREE_WAY_MATCH_FAILED', message: `3-way match ${threeWay.match_pct}% (tolerance ${threeWay.tolerance_pct}%)` });

    return { three_way_match: threeWay, advance_available: advanceAvailable, warnings };
  }

  /** Live settlement for the entry screen (POST /purchase-invoices/preview). */
  previewInvoice(auth: BusinessAuthUser, dto: PreviewPurchaseInvoiceRegisterDto, existingId?: string) {
    return this.preview(auth, dto as unknown as Parameters<typeof this.preview>[1], existingId ?? null);
  }

  protected async stockPlan(header: PurchaseInvoiceRegisterModel, lines: PurchaseInvoiceRegisterDetailsModel[], transaction: Transaction): Promise<StockPlanLine[]> {
    let challanMovedStock = false;

    if (header.purchase_challan_register_id) {
      const [challan] = await this.sequelize.query<{ stock_posted: boolean }>(
        'SELECT stock_posted FROM purchasemgmt.purchase_challan_register WHERE business_id = $1 AND id = $2',
        { bind: [header.business_id, header.purchase_challan_register_id], type: QueryTypes.SELECT, transaction },
      );

      challanMovedStock = !!challan?.stock_posted;
    }

    return lines
      .filter((line) => !(challanMovedStock && line.purchase_challan_register_details_id))
      .map((line) => ({ line, direction: 1 as const }));
  }

  protected async assertLinksPostable(header: PurchaseInvoiceRegisterModel, transaction: Transaction) {
    for (const [reg, id, label] of [
      ['purchase_challan_register', header.purchase_challan_register_id, 'Purchase challan'],
      ['purchase_order_register', header.purchase_order_register_id, 'Purchase order'],
    ] as const) {
      if (!id) continue;

      const [row] = await this.sequelize.query<{ status: string }>(`SELECT status FROM purchasemgmt.${reg} WHERE business_id = $1 AND id = $2`, {
        bind: [header.business_id, id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (row?.status !== 'posted') this.fail(`${label} is no longer posted`, 'LINKED_DOCUMENT_NOT_POSTED');
    }
  }

  protected async assertNoDependents(header: PurchaseInvoiceRegisterModel, transaction: Transaction) {
    await this.assertNotReferenced(header, 'purchase_returns_register', 'purchase_invoice_register_id', 'purchase returns', transaction);
  }
}

