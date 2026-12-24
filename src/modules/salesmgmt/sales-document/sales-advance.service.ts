import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextSeriesNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { SalesContextService } from './sales-context.service';

type Row = Record<string, unknown>;

/** Payment modes that bring no money in, so cannot be an advance. */
export const NON_CASH_MOPS = ['credit', 'credit_note', 'loyalty_points'];

const bad = (message: string, code: string, extra: Row = {}) => new BadRequestException({ message, details: { code, ...extra } });

/**
 * Who holds an advance. A sales order holds its own advances and those taken on proformas made from it (one shared
 * balance); a standalone proforma (blank, or from a quotation) holds its own (orderId null).
 */
export interface AdvanceHolder {
  orderId: string | null;
  proformaId: string | null;
}

/** "Advance Recd" input (cash / UPI / card / bank; not credit, credit note or loyalty points). */
export interface AdvanceInput {
  mode_of_payment_id: string;
  amount: string;
  reference_no?: string;
  counter_master_id?: string;
  comments?: string;
}

/** The document an advance is taken against, as the checks need it. */
export interface AdvanceDoc {
  label: string;
  status: string;
  converted_doc_type: string | null;
  customer_master_id: string | null;
  location_master_id: string;
  /** Advances on the holder together may not exceed this (the holder's total). */
  limit_total: string;
}

const CHAIN_TABLES: Record<string, string> = {
  sales_quotation: 'sales_quotation_register',
  sales_order: 'sales_order_register',
  sales_proforma: 'sales_proforma_register',
  sales_delivery_challan: 'sales_delivery_challan_register',
};

/**
 * Advance receipts (salesmgmt.sales_order_advance, ADV/<FY>/<n>) for sales orders and proforma invoices: record
 * (counted in the open shift of the counter), refund the unadjusted balance, list and balance per holder. Bills
 * adjust them automatically (SalesRegisterService via holderFor).
 */
@Injectable()
export class SalesAdvanceService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly sales: SalesContextService,
    private readonly context: PostingContextService,
  ) {}

  /** SQL condition (alias a) selecting the holder's advances; binds the holder id at $<at>. */
  holderSql(h: AdvanceHolder, at: number): { sql: string; bind: string } {
    if (h.orderId) return { sql: `a.sales_order_register_id = $${at}`, bind: h.orderId };
    if (h.proformaId) return { sql: `a.sales_order_register_id IS NULL AND a.sales_proforma_register_id = $${at}`, bind: h.proformaId };

    throw new Error('Advance holder needs an order or a proforma');
  }

  /** The holder for any sales document chain: the first sales order up the source links, else the first proforma. */
  async holderFor(businessId: string, docType: string | null | undefined, docId: string | null | undefined, t?: Transaction): Promise<AdvanceHolder | null> {
    let type = docType ?? null;
    let id = docId ?? null;
    let proformaId: string | null = null;

    for (let hops = 0; type && id && hops < 5; hops++) {
      if (type === 'sales_order') return { orderId: id, proformaId };
      if (type === 'sales_proforma' && !proformaId) proformaId = id;

      const table = CHAIN_TABLES[type];

      if (!table) break;

      const [row] = await this.sequelize.query<{ source_doc_type: string | null; source_doc_id: string | null }>(
        `SELECT source_doc_type, source_doc_id FROM salesmgmt.${table} WHERE business_id = $1 AND id = $2`,
        { bind: [businessId, id], type: QueryTypes.SELECT, transaction: t },
      );

      type = row?.source_doc_type ?? null;
      id = row?.source_doc_id ?? null;
    }

    return proformaId ? { orderId: null, proformaId } : null;
  }

  async balance(businessId: string, holder: AdvanceHolder, t?: Transaction): Promise<Decimal> {
    const w = this.holderSql(holder, 2);
    const [row] = await this.sequelize.query<{ balance: string }>(
      `SELECT COALESCE(sum(a.amount - a.adjusted_amount - a.refunded_amount), 0)::text AS balance FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND ${w.sql}`,
      { bind: [businessId, w.bind], type: QueryTypes.SELECT, transaction: t },
    );

    return D(row.balance);
  }

  /** Receipts of the holder with received / adjusted / refunded / balance; `paid` = received less refunds (money kept). */
  async list(businessId: string, holder: AdvanceHolder) {
    const w = this.holderSql(holder, 2);
    const rows = await this.sequelize.query<Row>(
      `SELECT a.id, a.receipt_no, a.receipt_date, a.sales_order_register_id, o.order_num, a.sales_proforma_register_id, pf.proforma_num,
              a.mode_of_payment_id, p.mop_name, p.mop_type, a.amount, a.adjusted_amount, a.refunded_amount,
              (a.amount - a.adjusted_amount - a.refunded_amount) AS balance, a.reference_no, a.counter_master_id, a.cashier_shift_id, a.status,
              a.refunded_at, a.refund_reason, a.comments, a.created_at, a.created_by
         FROM salesmgmt.sales_order_advance a
         JOIN accounts.mode_of_payment p ON p.business_id = a.business_id AND p.id = a.mode_of_payment_id
         LEFT JOIN salesmgmt.sales_order_register o ON o.business_id = a.business_id AND o.id = a.sales_order_register_id
         LEFT JOIN salesmgmt.sales_proforma_register pf ON pf.business_id = a.business_id AND pf.id = a.sales_proforma_register_id
        WHERE a.business_id = $1 AND ${w.sql} ORDER BY a.created_at`,
      { bind: [businessId, w.bind], type: QueryTypes.SELECT },
    );
    const sum = (k: string) => rows.reduce((acc, r) => acc.plus(r[k] as string), D(0));

    return {
      advances: rows,
      received: money(sum('amount')),
      adjusted: money(sum('adjusted_amount')),
      refunded: money(sum('refunded_amount')),
      paid: money(sum('amount').minus(sum('refunded_amount'))),
      balance: money(sum('balance')),
    };
  }

  /**
   * Receipt ADV/<FY>/<n> against a draft or posted document not yet invoiced. The money counts in the open shift of
   * the counter it was taken at; the holder's advances together may not exceed doc.limit_total.
   */
  async record(auth: BusinessAuthUser, holder: AdvanceHolder, doc: AdvanceDoc, dto: AdvanceInput, t: Transaction): Promise<void> {
    assertDocumentStatus(doc as { status: string }, [DocumentStatus.Draft, DocumentStatus.Posted], 'take an advance on');
    if (doc.converted_doc_type === 'sales_register') {
      throw new ConflictException({
        message: `The ${doc.label.toLowerCase()} is already invoiced; take the payment on the bill`,
        details: { code: doc.label === 'Sales order' ? 'ORDER_INVOICED' : 'ALREADY_INVOICED' },
      });
    }
    if (!doc.customer_master_id) throw bad('An advance needs a customer', 'CUSTOMER_REQUIRED');

    const amount = D(dto.amount);

    if (amount.lte(0)) throw bad('Advance must be greater than zero', 'INVALID_AMOUNT', { field: 'advance.amount' });

    const mop = await this.sales.modeOfPayment(auth.businessId, dto.mode_of_payment_id, t);

    if (NON_CASH_MOPS.includes(mop.mop_type)) throw bad(`${mop.mop_name} cannot be used for an advance`, 'MOP_NOT_ALLOWED', { field: 'advance.mode_of_payment_id' });

    // Serialise advances on one holder so two counters cannot both pass the limit check.
    await this.sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', {
      bind: [`advance:${auth.businessId}:${holder.orderId ?? holder.proformaId}`],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    const balance = await this.balance(auth.businessId, holder, t);

    if (balance.plus(amount).gt(doc.limit_total)) {
      throw bad(`Advances (${money(balance.plus(amount))}) would exceed the ${doc.label.toLowerCase()} total (${money(doc.limit_total)})`, 'ADVANCE_EXCEEDS_TOTAL', { field: 'advance.amount' });
    }

    const location = await this.context.location(auth.businessId, doc.location_master_id, t);
    const date = todayIst();
    const shiftId = await this.shiftFor(auth.businessId, dto.counter_master_id, location.id, t);

    await this.sales.assertDayOpen(auth.businessId, location.id, date, t);

    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const receiptNo = await nextSeriesNo(this.sequelize, t, { table: 'salesmgmt.sales_order_advance', column: 'receipt_no', businessId: auth.businessId, prefix: 'ADV', fyLabel: salesDocYear(year.fy_label) });

    await this.sequelize.query(
      `INSERT INTO salesmgmt.sales_order_advance (business_id, sales_order_register_id, sales_proforma_register_id, customer_master_id, location_master_id, financial_year_id,
              receipt_no, receipt_date, mode_of_payment_id, mop_account_id, amount, reference_no, counter_master_id, cashier_shift_id, comments, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9, $10, $11, $12, $13, $14, $15, $16, $16)`,
      {
        bind: [auth.businessId, holder.orderId, holder.proformaId, doc.customer_master_id, location.id, year.id, receiptNo, date, mop.id, mop.mop_account_id, money(amount),
          dto.reference_no ?? null, dto.counter_master_id ?? null, shiftId, dto.comments ?? null, auth.actorId],
        transaction: t,
      },
    );
  }

  /** Pays back the unadjusted balance of one of the holder's advances, out of the counter's open shift. */
  async refund(auth: BusinessAuthUser, holder: AdvanceHolder, advanceId: string, dto: { counter_master_id?: string; reason: string }, locationId: string, t: Transaction) {
    const w = this.holderSql(holder, 3);
    const [a] = await this.sequelize.query<Row>(`SELECT a.* FROM salesmgmt.sales_order_advance a WHERE a.business_id = $1 AND a.id = $2 AND ${w.sql} FOR UPDATE`, {
      bind: [auth.businessId, advanceId, w.bind],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (!a) throw new NotFoundException({ message: 'Advance not found', details: { code: 'ADVANCE_NOT_FOUND' } });

    const balance = D(a.amount as string).minus(a.adjusted_amount as string).minus(a.refunded_amount as string);

    if (a.status !== 'received' || balance.lte(0)) throw new ConflictException({ message: `Advance ${a.receipt_no} has nothing left to refund`, details: { code: 'ADVANCE_CLOSED' } });

    const shiftId = await this.shiftFor(auth.businessId, dto.counter_master_id, locationId, t);

    await this.sales.assertDayOpen(auth.businessId, locationId, todayIst(), t);
    await this.sequelize.query(
      `UPDATE salesmgmt.sales_order_advance SET refunded_amount = refunded_amount + $3, refund_shift_id = $4, refunded_at = now(), refunded_by = $5, refund_reason = $6,
              status = CASE WHEN adjusted_amount > 0 THEN 'adjusted' ELSE 'refunded' END, updated_at = now(), updated_by = $5
        WHERE business_id = $1 AND id = $2`,
      { bind: [auth.businessId, advanceId, money(balance), shiftId, auth.actorId, dto.reason], transaction: t },
    );
  }

  private async shiftFor(businessId: string, counterId: string | undefined, locationId: string, t: Transaction): Promise<string | null> {
    if (counterId) return (await this.sales.openShift(businessId, counterId, locationId, t)).id;

    const settings = await this.sales.settings(businessId, t);

    if (settings.require_open_shift) throw bad('counter_master_id is required (money is taken in an open shift)', 'COUNTER_REQUIRED', { field: 'counter_master_id' });

    return null;
  }
}
