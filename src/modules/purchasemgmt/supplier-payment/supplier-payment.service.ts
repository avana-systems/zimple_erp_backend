import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { CreateSupplierPaymentDto, SupplierPaymentQueryDto } from './supplier-payment.dto';
import { SupplierPaymentAllocationModel, SupplierPaymentModel } from './supplier-payment.model';

export interface OutstandingInvoice {
  id: string;
  purchase_invoice_no: string;
  purchase_invoice_date: string;
  due_date: string | null;
  net_amount: string;
  returned: string;
  paid: string;
  outstanding: string;
}

/** Supplier payments and invoice outstanding (feeds the supplier statement, SRD 4.17). */
@Injectable()
export class SupplierPaymentService {
  constructor(
    @InjectModel(SupplierPaymentModel) private readonly payments: typeof SupplierPaymentModel,
    @InjectModel(SupplierPaymentAllocationModel) private readonly allocations: typeof SupplierPaymentAllocationModel,
    private readonly accounts: AccountsMasterService,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: SupplierPaymentQueryDto) {
    const w = new SqlWhere('p.business_id = $1', businessId)
      .add('p.account_master_id = ?', q.account_master_id)
      .add('p.status = ?', q.status)
      .add('p.payment_date >= ?::date', q.from)
      .add('p.payment_date <= ?::date', q.to);

    return sqlPage(
      this.sequelize,
      `SELECT p.*, a.acc_name AS supplier_name FROM purchasemgmt.supplier_payment p JOIN accounts.accounts_master a ON a.business_id = p.business_id AND a.id = p.account_master_id WHERE ${w.sql}`,
      w.bind,
      'p.payment_date DESC, p.supplier_payment_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const payment = await this.payments.findOne({ where: { business_id: businessId, id } });

    if (!payment) throw new NotFoundException({ message: 'Supplier payment not found', details: { code: 'SUPPLIER_PAYMENT_NOT_FOUND' } });

    const allocations = await this.sequelize.query(
      `SELECT al.*, i.purchase_invoice_no, i.purchase_invoice_date FROM purchasemgmt.supplier_payment_allocation al
         JOIN purchasemgmt.purchase_invoice_register i ON i.business_id = al.business_id AND i.id = al.purchase_invoice_register_id
        WHERE al.business_id = $1 AND al.supplier_payment_id = $2`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...payment.toJSON(), allocations };
  }

  /** Posted invoices with what is still owed (net − returns − allocated payments), oldest due first. */
  async outstanding(businessId: string, supplierId: string, transaction?: Transaction): Promise<OutstandingInvoice[]> {
    const rows = await this.sequelize.query<OutstandingInvoice>(
      `SELECT i.id, i.purchase_invoice_no, i.purchase_invoice_date, i.due_date, i.net_amount,
              COALESCE((SELECT sum(r.net_amount) FROM purchasemgmt.purchase_returns_register r
                         WHERE r.business_id = i.business_id AND r.purchase_invoice_register_id = i.id AND r.status = 'posted'), 0) AS returned,
              COALESCE((SELECT sum(al.amount) FROM purchasemgmt.supplier_payment_allocation al
                          JOIN purchasemgmt.supplier_payment p ON p.business_id = al.business_id AND p.id = al.supplier_payment_id
                         WHERE al.business_id = i.business_id AND al.purchase_invoice_register_id = i.id AND p.status = 'posted'), 0) AS paid,
              0 AS outstanding
         FROM purchasemgmt.purchase_invoice_register i
        WHERE i.business_id = $1 AND i.account_master_id = $2 AND i.status = 'posted'
        ORDER BY COALESCE(i.due_date, i.purchase_invoice_date), i.purchase_invoice_register_code`,
      { bind: [businessId, supplierId], type: QueryTypes.SELECT, transaction },
    );

    return rows
      .map((r) => ({ ...r, returned: money(r.returned), paid: money(r.paid), outstanding: money(D(r.net_amount).minus(r.returned).minus(r.paid)) }))
      .filter((r) => D(r.outstanding).gt(0));
  }

  async create(auth: BusinessAuthUser, dto: CreateSupplierPaymentDto) {
    const id = await this.sequelize.transaction((t) => this.createInTransaction(auth, dto, t));

    return this.getDetail(auth.businessId, id);
  }

  /** Records a posted payment inside the caller's transaction (also used when a bank / cheque purchase bill is posted). Returns its id. */
  async createInTransaction(auth: BusinessAuthUser, dto: CreateSupplierPaymentDto, t: Transaction): Promise<string> {
    const supplier = await this.accounts.getSupplier(auth.businessId, dto.account_master_id, t);
    const location = await this.context.location(auth.businessId, dto.location_master_id, t);
    const date = dto.payment_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const amount = D(dto.amount);

    if (amount.lte(0)) throw new BadRequestException({ message: 'Amount must be positive', details: { code: 'INVALID_AMOUNT' } });

    const open = await this.outstanding(auth.businessId, supplier.id, t);
    let allocations = (dto.allocations ?? []).map((a) => ({ id: a.purchase_invoice_register_id, amount: D(a.amount) }));

    if (!allocations.length && dto.auto_allocate) {
      let left = amount;

      allocations = [];
      for (const inv of open) {
        if (left.lte(0)) break;

        const take = Decimal.min(left, inv.outstanding);

        allocations.push({ id: inv.id, amount: take });
        left = left.minus(take);
      }
    }

    const allocated = allocations.reduce((acc, a) => acc.plus(a.amount), D(0));

    if (allocated.gt(amount)) throw new BadRequestException({ message: 'Allocations exceed the payment amount', details: { code: 'OVER_ALLOCATED' } });

    for (const a of allocations) {
      const inv = open.find((o) => o.id === a.id);

      if (!inv) throw new BadRequestException({ message: 'Invoice is not an open invoice of this supplier', details: { code: 'INVOICE_NOT_OPEN', purchase_invoice_register_id: a.id } });
      if (a.amount.lte(0) || a.amount.gt(inv.outstanding)) {
        throw new BadRequestException({ message: `Invoice ${inv.purchase_invoice_no} has ${inv.outstanding} outstanding`, details: { code: 'OVER_ALLOCATED', purchase_invoice_register_id: a.id } });
      }
    }

    const code = await nextBusinessCode(this.sequelize, t, 'purchasemgmt.supplier_payment', 'supplier_payment_code', auth.businessId);
    const payment = await this.payments.create(
      {
        business_id: auth.businessId,
        supplier_payment_code: code,
        payment_no: await nextDocNo(this.sequelize, t, 'purchasemgmt.supplier_payment', auth.businessId, year.id, 'SP', year.fy_label),
        payment_date: date,
        account_master_id: supplier.id,
        location_master_id: location.id,
        financial_year_id: year.id,
        financial_year: year.fy_label,
        amount: money(amount),
        mode_of_payment_id: dto.mode_of_payment_id ?? null,
        reference_no: dto.reference_no ?? null,
        remarks: dto.remarks ?? null,
        status: 'posted',
        created_by: auth.actorId,
      },
      { transaction: t },
    );

    await this.allocations.bulkCreate(
      allocations.map((a) => ({ business_id: auth.businessId, supplier_payment_id: payment.id, purchase_invoice_register_id: a.id, amount: money(a.amount) })),
      { transaction: t },
    );

    return payment.id;
  }

  /** A supplier's posted payments that still have an unallocated part (advances / on-account), oldest first. */
  async advances(businessId: string, supplierId: string, transaction?: Transaction) {
    const rows = await this.sequelize.query<{ id: string; payment_no: string; payment_date: string; amount: string; allocated: string }>(
      `SELECT p.id, p.payment_no, p.payment_date, p.amount,
              COALESCE((SELECT sum(al.amount) FROM purchasemgmt.supplier_payment_allocation al
                         WHERE al.business_id = p.business_id AND al.supplier_payment_id = p.id), 0) AS allocated
         FROM purchasemgmt.supplier_payment p
        WHERE p.business_id = $1 AND p.account_master_id = $2 AND p.status = 'posted'
        ORDER BY p.payment_date, p.supplier_payment_code`,
      { bind: [businessId, supplierId], type: QueryTypes.SELECT, transaction },
    );

    return rows
      .map((r) => ({ ...r, allocated: money(r.allocated), available: money(D(r.amount).minus(r.allocated)) }))
      .filter((r) => D(r.available).gt(0));
  }

  /**
   * "Advance Adj." on a purchase bill: settles up to `limit` of the invoice from the supplier's unallocated payments,
   * oldest first. Returns the amount adjusted.
   */
  async adjustAdvances(businessId: string, supplierId: string, invoiceId: string, limit: string, t: Transaction): Promise<string> {
    let left = D(limit);
    const rows: { business_id: string; supplier_payment_id: string; purchase_invoice_register_id: string; amount: string }[] = [];

    for (const advance of await this.advances(businessId, supplierId, t)) {
      if (left.lte(0)) break;

      const take = Decimal.min(left, advance.available);

      rows.push({ business_id: businessId, supplier_payment_id: advance.id, purchase_invoice_register_id: invoiceId, amount: money(take) });
      left = left.minus(take);
    }

    if (rows.length) await this.allocations.bulkCreate(rows, { transaction: t });

    return money(D(limit).minus(left));
  }

  /** Cancelling a bill: its allocations are released, so what was paid against it stays with the supplier as an advance. */
  async releaseInvoice(businessId: string, invoiceId: string, t: Transaction): Promise<number> {
    return this.allocations.destroy({ where: { business_id: businessId, purchase_invoice_register_id: invoiceId }, transaction: t });
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const payment = await this.payments.findOne({ where: { business_id: auth.businessId, id } });

    if (!payment) throw new NotFoundException({ message: 'Supplier payment not found', details: { code: 'SUPPLIER_PAYMENT_NOT_FOUND' } });
    if (payment.status !== 'posted') throw new ConflictException({ message: 'Payment is already cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });

    await payment.update({ status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId });

    return this.getDetail(auth.businessId, id);
  }
}
