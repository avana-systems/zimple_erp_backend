import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { CustomerLoyaltyService } from '../../customermgmt/customer-loyalty/customer-loyalty.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { CreditNoteService } from '../credit-note/credit-note.service';
import { CustomerRow, SalesContextService } from '../sales-document/sales-context.service';
import { computeSalesLine, computeSalesTotals, SalesTaxResult } from '../sales-document/sales-tax.util';
import { CreateSalesReturnDto, SalesReturnQueryDto } from './sales-return-register.dto';
import { SalesReturnRegisterDetailsModel, SalesReturnRegisterModel, SalesReturnRegisterMopModel } from './sales-return-register.model';

interface BillLine {
  id: string;
  sales_register_id: string;
  item_master_id: string;
  item_child_barcode_id: string | null;
  item_child_barcode: string | null;
  item_barcode: string | null;
  item_mrp: string | null;
  item_pur_rate: string | null;
  item_sale_rate: string;
  item_qty: string;
  discount_pct: string;
  item_tax_master_id: string | null;
  item_gst_rate: string;
  cess_rate: string;
  returned: string;
}

/**
 * Sales returns (SRD 3.04-3.06). Bill lines are returned at the price and GST they were sold at; quantities
 * are capped by what is still returnable. Restocked goods go back into their lot; damaged goods go to
 * quarantine. A credit balance on the bill is cleared first, the rest is refunded by cash, the original
 * payment mode, bank or a credit note.
 */
@Injectable()
export class SalesReturnRegisterService {
  constructor(
    @InjectModel(SalesReturnRegisterModel) private readonly returns: typeof SalesReturnRegisterModel,
    @InjectModel(SalesReturnRegisterDetailsModel) private readonly lines: typeof SalesReturnRegisterDetailsModel,
    @InjectModel(SalesReturnRegisterMopModel) private readonly mops: typeof SalesReturnRegisterMopModel,
    private readonly sales: SalesContextService,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly creditNotes: CreditNoteService,
    private readonly loyalty: CustomerLoyaltyService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: SalesReturnQueryDto) {
    const w = new SqlWhere('r.business_id = $1', businessId)
      .add('r.location_master_id = ?', q.location_master_id)
      .add('r.customer_master_id = ?', q.customer_master_id)
      .add('r.sales_register_id = ?', q.sales_register_id)
      .add('r.cashier_shift_id = ?', q.cashier_shift_id)
      .add('r.refund_method = ?', q.refund_method)
      .add('r.status = ?', q.status)
      .add('r.business_date >= ?::date', q.from)
      .add('r.business_date <= ?::date', q.to)
      .add('(r.return_bill_num ILIKE ? OR r.bill_num ILIKE ?)', q.search ? `%${q.search}%` : undefined);

    return sqlPage(
      this.sequelize,
      `SELECT r.id, r.return_bill_num, r.bill_num, r.business_date, r.sale_return_date_time, r.location_master_id, r.customer_master_id, c.customer_name,
              t.sales_return_type_name, r.total_amount, r.refund_method, r.refunded_amount, r.credit_note_id, r.status
         FROM salesmgmt.sales_return_register r
         JOIN salesmgmt.sales_return_type t ON t.business_id = r.business_id AND t.id = r.sales_return_type_id
         LEFT JOIN customermgmt.customer_master c ON c.business_id = r.business_id AND c.id = r.customer_master_id
        WHERE ${w.sql}`,
      w.bind,
      'r.sale_return_date_time DESC, r.sales_return_register_code DESC',
      q.page,
      q.pageSize,
    );
  }

  /** Refund register (SRD 3.06): money paid back and credit notes issued for returns. */
  refunds(businessId: string, q: SalesReturnQueryDto) {
    const w = new SqlWhere('r.business_id = $1', businessId)
      .add('r.location_master_id = ?', q.location_master_id)
      .add('r.cashier_shift_id = ?', q.cashier_shift_id)
      .add('r.refund_method = ?', q.refund_method)
      .add('r.business_date >= ?::date', q.from)
      .add('r.business_date <= ?::date', q.to);

    return sqlPage(
      this.sequelize,
      `SELECT r.id AS sales_return_register_id, r.return_bill_num, r.bill_num, r.business_date, r.refund_method, r.status AS return_status,
              COALESCE(p.mop_name, 'Credit note') AS refunded_via, COALESCE(m.mop_id_amount, cn.amount) AS amount,
              m.mop_amount_reference_no AS reference_no, cn.credit_note_no, cn.status AS credit_note_status, cn.balance AS credit_note_balance
         FROM salesmgmt.sales_return_register r
         LEFT JOIN salesmgmt.sales_return_register_mop m ON m.business_id = r.business_id AND m.sales_return_register_id = r.id
         LEFT JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
         LEFT JOIN salesmgmt.credit_note cn ON cn.business_id = r.business_id AND cn.id = r.credit_note_id
        WHERE ${w.sql} AND (m.id IS NOT NULL OR cn.id IS NOT NULL)`,
      w.bind,
      'r.sale_return_date_time DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const [lines, refunds] = await Promise.all([
      this.sequelize.query(
        `SELECT d.*, im.item_name FROM salesmgmt.sales_return_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
          WHERE d.business_id = $1 AND d.sales_return_register_id = $2 ORDER BY d.line_no`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.mops.findAll({ where: { business_id: businessId, sales_return_register_id: id } }),
    ]);

    return { ...header.toJSON(), lines, refunds };
  }

  async create(auth: BusinessAuthUser, dto: CreateSalesReturnDto) {
    const { id, warnings } = await this.sequelize.transaction((t) => this.createInTransaction(auth, dto, t));

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const warnings = await this.sequelize.transaction(async (transaction) => {
      const ret = await this.header(auth.businessId, id, transaction);

      if (ret.status !== 'posted') throw new ConflictException({ message: 'Return is already cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });

      await this.sales.assertDayOpen(auth.businessId, ret.location_master_id, ret.business_date, transaction);

      if (ret.credit_note_id) await this.creditNotes.cancelInTransaction(auth, await this.creditNotes.get(auth.businessId, ret.credit_note_id, transaction), dto.cancel_reason, transaction);

      const { warnings: w } = await this.posting.reverseDocument(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'sales_return', sourceDocId: id },
        transaction,
      );

      await this.loyalty.restoreForReturnCancel(auth, id, transaction);

      await this.sequelize.query(
        `UPDATE inventorymgmt.stock_quarantine SET status = 'closed', updated_at = now() WHERE business_id = $1 AND source_doc_type = 'sales_return' AND source_doc_id = $2`,
        { bind: [auth.businessId, id], transaction },
      );
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_agent_commission SET status = 'cancelled', updated_at = now() WHERE business_id = $1 AND sales_return_register_id = $2 AND status = 'accrued'`,
        { bind: [auth.businessId, id], transaction },
      );

      // Restore the credit balance that the return cleared on the bill.
      const cleared = D(ret.total_amount).minus(ret.refunded_amount);

      if (ret.sales_register_id && cleared.gt(0)) {
        await this.sequelize.query(
          `UPDATE salesmgmt.sales_register SET balance_due = balance_due + $3,
                  payment_status = CASE WHEN paid_amount = 0 THEN 'unpaid' ELSE 'partial' END, updated_at = now()
            WHERE business_id = $1 AND id = $2`,
          { bind: [auth.businessId, ret.sales_register_id, money(cleared)], transaction },
        );
      }

      await ret.update({ status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId }, { transaction });

      return w;
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  private async header(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.returns.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Sales return not found', details: { code: 'SALES_RETURN_NOT_FOUND' } });

    return row;
  }

  private async createInTransaction(auth: BusinessAuthUser, dto: CreateSalesReturnDto, transaction: Transaction) {
    const settings = await this.sales.settings(auth.businessId, transaction);
    const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
    const date = dto.business_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, transaction);

    await this.sales.assertDayOpen(auth.businessId, location.id, date, transaction);

    const shiftId = dto.counter_master_id ? (await this.sales.openShift(auth.businessId, dto.counter_master_id, location.id, transaction)).id : null;

    if (!shiftId && settings.require_open_shift && ['cash', 'original_mop'].includes(dto.refund_method)) {
      throw new BadRequestException({ message: 'counter_master_id is required to pay a refund from the till', details: { code: 'COUNTER_REQUIRED' } });
    }

    const [type] = await this.sequelize.query<{ id: string; restock_default: boolean; sales_return_type_name: string; is_active: boolean }>(
      'SELECT id, restock_default, sales_return_type_name, is_active FROM salesmgmt.sales_return_type WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, dto.sales_return_type_id], type: QueryTypes.SELECT, transaction },
    );

    if (!type?.is_active) throw new BadRequestException({ message: 'Return reason not found or inactive', details: { code: 'SALES_RETURN_TYPE_INVALID' } });

    // Original bill.
    type BillHead = { id: string; bill_num: string; customer_master_id: string | null; is_inter_state: boolean; price_includes_tax: boolean; balance_due: string; status: string; sales_agent_master_id: string | null; taxable_amount: string };
    let bill = null as BillHead | null;
    const billLines = new Map<string, BillLine>();

    if (dto.sales_register_id) {
      [bill] = await this.sequelize.query<BillHead>(
        `SELECT id, bill_num, customer_master_id, is_inter_state, price_includes_tax, balance_due, status, sales_agent_master_id, taxable_amount
           FROM salesmgmt.sales_register WHERE business_id = $1 AND id = $2 FOR UPDATE`,
        { bind: [auth.businessId, dto.sales_register_id], type: QueryTypes.SELECT, transaction },
      );

      if (!bill) throw new BadRequestException({ message: 'Bill not found', details: { code: 'SALES_BILL_NOT_FOUND' } });
      if (bill.status !== 'posted') throw new BadRequestException({ message: 'Bill is cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });

      const rows = await this.sequelize.query<BillLine>(
        `SELECT d.*, COALESCE((SELECT sum(x.item_qty) FROM salesmgmt.sales_return_register_details x
                  JOIN salesmgmt.sales_return_register h ON h.business_id = x.business_id AND h.id = x.sales_return_register_id
                 WHERE x.business_id = d.business_id AND x.sales_register_details_id = d.id AND h.status <> 'cancelled'), 0) AS returned
           FROM salesmgmt.sales_register_details d WHERE d.business_id = $1 AND d.sales_register_id = $2`,
        { bind: [auth.businessId, bill.id], type: QueryTypes.SELECT, transaction },
      );

      for (const r of rows) billLines.set(r.id, r);
    } else if (dto.refund_method === 'original_mop') {
      throw new BadRequestException({ message: 'original_mop refunds need the original bill', details: { code: 'BILL_REQUIRED' } });
    }

    const customerId = dto.customer_master_id ?? bill?.customer_master_id ?? null;
    const customer: CustomerRow | null = customerId ? await this.sales.customer(auth.businessId, customerId, transaction) : null;
    const interState = bill ? bill.is_inter_state : this.sales.interState(location, customer);
    const inclusive = bill ? bill.price_includes_tax : settings.price_includes_tax;
    const built: {
      row: Record<string, unknown>;
      tax: SalesTaxResult;
      restock: boolean;
      serials: string[];
      tracked: boolean;
      /** Bundle line: components go back instead (sold line + its quantity, when returned against a bill line). */
      bundle: { soldLineId: string | null; soldQty: string | null } | null;
    }[] = [];

    for (const [i, line] of dto.lines.entries()) {
      const n = i + 1;
      const fail: (m: string, c: string) => never = (m, c) => {
        throw new BadRequestException({ message: `Line ${n}: ${m}`, details: { code: c, line: n } });
      };

      if (D(line.item_qty).lte(0)) fail('quantity must be greater than zero', 'INVALID_QTY');

      let base: Omit<BillLine, 'id' | 'sales_register_id' | 'returned' | 'item_qty'>;

      if (line.sales_register_details_id) {
        const original = billLines.get(line.sales_register_details_id);

        if (!original) fail('bill line does not belong to the bill', 'SOURCE_LINE_MISMATCH');

        const open = D(original.item_qty).minus(original.returned);

        if (D(line.item_qty).gt(open)) {
          throw new BadRequestException({
            message: `Line ${n}: only ${qty(open)} of this bill line can still be returned`,
            details: { code: 'RETURN_EXCEEDS_SOLD', line: n, returnable: qty(open) },
          });
        }
        base = original;
      } else {
        if (!line.item_master_id || !line.item_child_barcode_id) fail('item_master_id and item_child_barcode_id are needed without a bill line', 'LOT_REQUIRED');

        const [lot] = await this.sequelize.query<{ item_master_id: string; item_child_barcode: string; item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null }>(
          'SELECT item_master_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
          { bind: [auth.businessId, line.item_child_barcode_id], type: QueryTypes.SELECT, transaction },
        );

        if (!lot || lot.item_master_id !== line.item_master_id) fail('lot does not belong to the item', 'LOT_ITEM_MISMATCH');

        const [tax] = await this.sequelize.query<{ id: string; item_tax_rate: string; item_cess_rate: string }>(
          `SELECT t.id, t.item_tax_rate, t.item_cess_rate FROM inventorymgmt.item_master im
             JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
            WHERE im.business_id = $1 AND im.id = $2`,
          { bind: [auth.businessId, line.item_master_id], type: QueryTypes.SELECT, transaction },
        );
        const rate = line.item_sale_rate ?? lot.item_child_sales_rate;

        if (!rate) fail('item_sale_rate is required', 'RATE_REQUIRED');

        base = {
          item_master_id: line.item_master_id,
          item_child_barcode_id: line.item_child_barcode_id,
          item_child_barcode: lot.item_child_barcode,
          item_barcode: null,
          item_mrp: lot.item_child_mrp,
          item_pur_rate: lot.item_child_purchase_rate,
          item_sale_rate: rate,
          discount_pct: '0',
          item_tax_master_id: tax.id,
          item_gst_rate: tax.item_tax_rate,
          cess_rate: tax.item_cess_rate,
        };
      }

      const tax = computeSalesLine({
        qty: line.item_qty,
        rate: base.item_sale_rate,
        discount_pct: base.discount_pct,
        gst_rate: base.item_gst_rate,
        cess_rate: base.cess_rate,
        inclusive,
        interState,
      });
      const [tracked] = await this.sequelize.query<{ is_stock_tracked: boolean; item_structure: string }>(
        `SELECT it.is_stock_tracked, im.item_structure FROM inventorymgmt.item_master im JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
          WHERE im.business_id = $1 AND im.id = $2`,
        { bind: [auth.businessId, base.item_master_id], type: QueryTypes.SELECT, transaction },
      );

      built.push({
        row: {
          line_no: n,
          item_master_id: base.item_master_id,
          item_barcode: base.item_barcode,
          item_child_barcode_id: base.item_child_barcode_id,
          item_child_barcode: base.item_child_barcode,
          item_mrp: base.item_mrp,
          item_pur_rate: base.item_pur_rate,
          item_sale_rate: money(base.item_sale_rate),
          item_qty: qty(line.item_qty),
          discount_pct: tax.discount_pct,
          discount_amount: tax.discount_amount,
          item_tax_master_id: base.item_tax_master_id,
          item_gst_rate: base.item_gst_rate,
          cess_rate: base.cess_rate,
          taxable_value: tax.taxable_value,
          cgst_amount: tax.cgst_amount,
          sgst_amount: tax.sgst_amount,
          igst_amount: tax.igst_amount,
          cess_amount: tax.cess_amount,
          item_row_total: tax.item_row_total,
          sales_register_details_id: line.sales_register_details_id ?? null,
          restock: line.restock ?? type.restock_default,
          return_reason: line.return_reason ?? null,
        },
        tax,
        restock: line.restock ?? type.restock_default,
        serials: line.serial_numbers ?? [],
        tracked: !!tracked?.is_stock_tracked && tracked.item_structure !== 'bundle',
        bundle:
          tracked?.item_structure === 'bundle'
            ? { soldLineId: line.sales_register_details_id ?? null, soldQty: line.sales_register_details_id ? billLines.get(line.sales_register_details_id)!.item_qty : null }
            : null,
      });
    }

    const totals = computeSalesTotals(built.map((b) => b.tax), {}, settings.round_off_to);
    const total = D(totals.total_amount);

    // Clear credit owed on the bill first; refund the rest.
    const clearCredit = bill ? Decimal.min(total, bill.balance_due) : new Decimal(0);
    const refund = total.minus(clearCredit);
    const code = await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_return_register', 'sales_return_register_code', auth.businessId);
    const returnNo = await nextDocNo(this.sequelize, transaction, 'salesmgmt.sales_return_register', auth.businessId, year.id, settings.return_number_prefix, year.fy_label);

    const ret = await this.returns.create(
      {
        business_id: auth.businessId,
        sales_return_register_code: code,
        location_master_id: location.id,
        counter_master_id: dto.counter_master_id ?? null,
        cashier_shift_id: shiftId,
        financial_year_id: year.id,
        financial_year: year.fy_label,
        sales_return_type_id: type.id,
        sales_register_id: bill?.id ?? null,
        bill_num: bill?.bill_num ?? null,
        return_bill_num: returnNo,
        customer_master_id: customer?.id ?? null,
        business_date: date,
        is_inter_state: interState,
        place_of_supply: interState ? customer?.customer_state_code ?? null : location.state_code,
        taxable_amount: totals.taxable_amount,
        cgst_amount: totals.cgst_amount,
        sgst_amount: totals.sgst_amount,
        igst_amount: totals.igst_amount,
        cess_amount: totals.cess_amount,
        round_off: totals.round_off,
        total_amount: totals.total_amount,
        refund_method: refund.gt(0) ? dto.refund_method : 'none',
        refunded_amount: money(refund),
        comments: dto.comments ?? null,
        status: 'posted',
        created_by: auth.actorId,
      },
      { transaction },
    );

    const lineModels = await this.lines.bulkCreate(
      built.map((b) => ({ ...b.row, business_id: auth.businessId, sales_return_register_id: ret.id })),
      { transaction },
    );

    // Refund.
    if (refund.gt(0)) {
      if (dto.refund_method === 'credit_note') {
        const note = await this.creditNotes.issue(
          auth,
          {
            customer_master_id: customer?.id ?? null,
            location_master_id: location.id,
            date,
            reason: `Return ${returnNo}${bill ? ` against ${bill.bill_num}` : ''}: ${type.sales_return_type_name}`,
            amount: money(refund),
            source_doc_type: 'sales_return',
            source_doc_id: ret.id,
          },
          transaction,
        );

        await ret.update({ credit_note_id: note.id }, { transaction });
      } else if (dto.refund_method !== 'none') {
        let mop: { id: string; mop_account_id: string | null };

        if (dto.refund_method === 'cash') mop = await this.sales.mopByType(auth.businessId, 'cash', transaction);
        else if (dto.refund_method === 'bank') {
          if (!dto.mode_of_payment_id) throw new BadRequestException({ message: 'mode_of_payment_id is required for bank refunds', details: { code: 'MOP_REQUIRED' } });
          mop = await this.sales.modeOfPayment(auth.businessId, dto.mode_of_payment_id, transaction);
        } else {
          const [original] = await this.sequelize.query<{ id: string; mop_account_id: string | null }>(
            `SELECT p.id, p.mop_account_id FROM salesmgmt.sales_register_mop m JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
              WHERE m.business_id = $1 AND m.sales_register_id = $2 AND p.mop_type NOT IN ('credit', 'credit_note', 'loyalty_points') ORDER BY m.mop_id_amount DESC LIMIT 1`,
            { bind: [auth.businessId, bill!.id], type: QueryTypes.SELECT, transaction },
          );

          mop = original ?? (await this.sales.mopByType(auth.businessId, 'cash', transaction));
        }

        await this.mops.create(
          {
            business_id: auth.businessId,
            sales_return_register_id: ret.id,
            mode_of_payment_id: mop.id,
            mop_account_id: mop.mop_account_id,
            mop_id_amount: money(refund),
            mop_amount_reference_no: dto.reference_no ?? null,
            cashier_shift_id: shiftId,
            created_by: auth.actorId,
          },
          { transaction },
        );
        await ret.update({ mop_id: mop.id, mop_acc_id: mop.mop_account_id }, { transaction });
      }
    }

    // Take back the loyalty points the returned value earned.
    if (bill) {
      await this.loyalty.reverseForReturn(auth, { salesRegisterId: bill.id, salesReturnRegisterId: ret.id, returnAmount: total }, transaction);
    }

    if (bill && clearCredit.gt(0)) {
      await this.sequelize.query(
        `UPDATE salesmgmt.sales_register SET balance_due = balance_due - $3,
                payment_status = CASE WHEN balance_due - $3 <= 0 THEN 'paid' ELSE payment_status END, updated_at = now()
          WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, bill.id, money(clearCredit)], transaction },
      );
    }

    // Stock back into the lots; damaged goods go on to quarantine.
    const movements: StockMovementInput[] = [];
    const quarantine: StockMovementInput[] = [];

    lineModels.forEach((line, i) => {
      if (!built[i].tracked || !line.item_child_barcode_id) return;

      const base = { location_master_id: location.id, item_master_id: line.item_master_id, item_child_barcode_id: line.item_child_barcode_id, source_line_id: line.id };

      movements.push({ ...base, qty: line.item_qty!, movement_type: 'sales_return', serial_numbers: built[i].serials });
      if (!built[i].restock) quarantine.push({ ...base, qty: D(line.item_qty!).neg().toString(), movement_type: 'quarantine_out', serial_numbers: built[i].serials });
    });

    // Returned bundles: their components go back into the lots the sale took them from.
    for (const [i, line] of lineModels.entries()) {
      const bundle = built[i].bundle;

      if (!bundle) continue;

      const back = await this.posting.explodeBundleReturn(
        auth.businessId,
        location.id,
        line.item_master_id,
        line.item_qty!,
        bill && bundle.soldLineId && bundle.soldQty ? { docType: 'sales_register', docId: bill.id, lineId: bundle.soldLineId, soldQty: bundle.soldQty } : null,
        line.id,
        transaction,
      );

      movements.push(...back);
      if (!built[i].restock) quarantine.push(...back.map((m) => ({ ...m, qty: D(m.qty).neg().toString(), movement_type: 'quarantine_out' as const })));
    }

    const ctx = { businessId: auth.businessId, actorId: auth.actorId, movementDate: date, sourceDocType: 'sales_return' as const, sourceDocId: ret.id };
    const posted = await this.posting.post(ctx, [...movements, ...quarantine], transaction);
    const warnings: StockWarning[] = posted.warnings;

    for (const q of quarantine) {
      await this.sequelize.query(
        `INSERT INTO inventorymgmt.stock_quarantine (business_id, stock_quarantine_code, location_master_id, item_master_id, item_child_barcode_id, item_qty, reason,
                source_doc_type, source_doc_id, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'sales_return', $8, 'quarantined', $9)`,
        {
          bind: [
            auth.businessId,
            await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.stock_quarantine', 'stock_quarantine_code', auth.businessId),
            location.id,
            q.item_master_id,
            q.item_child_barcode_id,
            qty(D(q.qty).neg()),
            `Returned on ${returnNo}: ${type.sales_return_type_name}`,
            ret.id,
            auth.actorId,
          ],
          transaction,
        },
      );
    }

    // Commission clawback for agent bills.
    if (bill?.sales_agent_master_id) {
      const [rule] = await this.sequelize.query<{ commission_pct: string; commission_basis: string }>(
        'SELECT commission_pct, commission_basis FROM salesmgmt.sales_agent_master WHERE business_id = $1 AND id = $2',
        { bind: [auth.businessId, bill.sales_agent_master_id], type: QueryTypes.SELECT, transaction },
      );
      const base = rule.commission_basis === 'net' ? totals.total_amount : totals.taxable_amount;

      await this.sequelize.query(
        `INSERT INTO salesmgmt.sales_agent_commission (business_id, sales_agent_master_id, sales_return_register_id, business_date, commission_base, commission_pct, commission_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        { bind: [auth.businessId, bill.sales_agent_master_id, ret.id, date, money(D(base).neg()), rule.commission_pct, money(D(base).times(rule.commission_pct).div(100).neg())], transaction },
      );
    }

    return { id: ret.id, warnings };
  }
}
