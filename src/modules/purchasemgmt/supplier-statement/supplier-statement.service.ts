import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { D, money } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { ReconcileStatementDto, ReconciliationQueryDto, StatementQueryDto } from './supplier-statement.dto';
import { SupplierStatementReconciliationLineModel, SupplierStatementReconciliationModel } from './supplier-statement.model';

export interface LedgerEntry {
  entry_date: string;
  doc_type: 'purchase_invoice' | 'purchase_return' | 'supplier_payment';
  doc_id: string;
  document_no: string | null;
  reference_no: string | null;
  debit: string;
  credit: string;
  balance?: string;
}

/**
 * Supplier statement (our books) and reconciliation against the supplier's statement (SRD 4.17).
 * Credit = invoices (we owe more); debit = returns and payments. Balance = amount we owe.
 */
@Injectable()
export class SupplierStatementService {
  constructor(
    @InjectModel(SupplierStatementReconciliationModel) private readonly recons: typeof SupplierStatementReconciliationModel,
    @InjectModel(SupplierStatementReconciliationLineModel) private readonly reconLines: typeof SupplierStatementReconciliationLineModel,
    private readonly accounts: AccountsMasterService,
    private readonly sequelize: Sequelize,
  ) {}

  async statement(businessId: string, supplierId: string, q: StatementQueryDto) {
    const supplier = await this.accounts.getSupplier(businessId, supplierId);
    const signedOpening = D(supplier.acc_opp_bal ?? 0).times(supplier.acc_opp_bal_type === 'Dr' ? -1 : 1);
    const before = await this.entries(businessId, supplierId, '1900-01-01', this.dayBefore(q.from));
    const opening = before.reduce((acc, e) => acc.plus(e.credit).minus(e.debit), signedOpening);
    const entries = await this.entries(businessId, supplierId, q.from, q.to);
    let running = opening;

    for (const e of entries) {
      running = running.plus(e.credit).minus(e.debit);
      e.balance = money(running);
    }

    return {
      account_master_id: supplierId,
      supplier_name: supplier.acc_name,
      from: q.from,
      to: q.to,
      opening_balance: money(opening),
      total_credit: money(entries.reduce((a, e) => a.plus(e.credit), D(0))),
      total_debit: money(entries.reduce((a, e) => a.plus(e.debit), D(0))),
      closing_balance: money(running),
      entries,
    };
  }

  /** Matches the supplier's statement lines to our entries by document number and amount. */
  async reconcile(auth: BusinessAuthUser, supplierId: string, dto: ReconcileStatementDto) {
    const ours = await this.statement(auth.businessId, supplierId, { from: dto.period_from, to: dto.period_to });
    const unmatched = [...ours.entries];
    const norm = (s: string | null | undefined) => (s ?? '').replace(/[^0-9a-z]/gi, '').toUpperCase();
    const lines: Record<string, unknown>[] = [];

    for (const line of dto.lines) {
      const amount = D(line.credit ?? 0).minus(line.debit ?? 0);
      const idx = unmatched.findIndex((e) => norm(line.document_no) !== '' && [norm(e.document_no), norm(e.reference_no)].includes(norm(line.document_no)));
      const entry = idx >= 0 ? unmatched.splice(idx, 1)[0] : null;
      const ourAmount = entry ? D(entry.credit).minus(entry.debit) : null;

      lines.push({
        entry_date: line.entry_date ?? null,
        document_no: line.document_no ?? null,
        debit: money(line.debit ?? 0),
        credit: money(line.credit ?? 0),
        match_status: !entry ? 'missing_in_books' : ourAmount!.eq(amount) ? 'matched' : 'amount_mismatch',
        matched_doc_type: entry?.doc_type ?? null,
        matched_doc_id: entry?.doc_id ?? null,
        our_amount: ourAmount ? money(ourAmount) : null,
        note: entry && !ourAmount!.eq(amount) ? `Our books: ${money(ourAmount!)}` : null,
      });
    }
    for (const e of unmatched) {
      lines.push({
        entry_date: e.entry_date,
        document_no: e.document_no ?? e.reference_no,
        debit: '0.00',
        credit: '0.00',
        match_status: 'missing_in_statement',
        matched_doc_type: e.doc_type,
        matched_doc_id: e.doc_id,
        our_amount: money(D(e.credit).minus(e.debit)),
        note: 'In our books, not on the supplier statement',
      });
    }

    const id = await this.sequelize.transaction(async (t) => {
      const matched = lines.filter((l) => l.match_status === 'matched').length;
      const recon = await this.recons.create(
        {
          business_id: auth.businessId,
          supplier_statement_reconciliation_code: await nextBusinessCode(this.sequelize, t, 'purchasemgmt.supplier_statement_reconciliation', 'supplier_statement_reconciliation_code', auth.businessId),
          account_master_id: supplierId,
          period_from: dto.period_from,
          period_to: dto.period_to,
          our_closing_balance: ours.closing_balance,
          supplier_closing_balance: money(dto.supplier_closing_balance),
          difference_amount: money(D(dto.supplier_closing_balance).minus(ours.closing_balance)),
          matched_count: matched,
          unmatched_count: lines.length - matched,
          status: 'open',
          remarks: dto.remarks ?? null,
          created_by: auth.actorId,
        },
        { transaction: t },
      );

      await this.reconLines.bulkCreate(lines.map((l) => ({ ...l, business_id: auth.businessId, supplier_statement_reconciliation_id: recon.id })), { transaction: t });

      return recon.id;
    });

    return this.getReconciliation(auth.businessId, id);
  }

  listReconciliations(businessId: string, q: ReconciliationQueryDto) {
    return this.recons.findAll({
      where: { business_id: businessId, ...(q.account_master_id ? { account_master_id: q.account_master_id } : {}) },
      order: [['created_at', 'DESC']],
    });
  }

  async getReconciliation(businessId: string, id: string) {
    const recon = await this.recons.findOne({ where: { business_id: businessId, id } });

    if (!recon) throw new NotFoundException({ message: 'Reconciliation not found', details: { code: 'RECONCILIATION_NOT_FOUND' } });

    const lines = await this.reconLines.findAll({ where: { business_id: businessId, supplier_statement_reconciliation_id: id }, order: [['entry_date', 'ASC']] });

    return { ...recon.toJSON(), lines };
  }

  async markReconciled(auth: BusinessAuthUser, id: string) {
    const recon = await this.recons.findOne({ where: { business_id: auth.businessId, id } });

    if (!recon) throw new NotFoundException({ message: 'Reconciliation not found', details: { code: 'RECONCILIATION_NOT_FOUND' } });
    if (recon.status === 'reconciled') throw new ConflictException({ message: 'Already reconciled', details: { code: 'INVALID_DOCUMENT_STATUS' } });

    await recon.update({ status: 'reconciled', updated_by: auth.actorId });

    return this.getReconciliation(auth.businessId, id);
  }

  private entries(businessId: string, supplierId: string, from: string, to: string) {
    return this.sequelize.query<LedgerEntry>(
      `SELECT * FROM (
         SELECT purchase_invoice_date AS entry_date, 'purchase_invoice' AS doc_type, id AS doc_id, purchase_invoice_no AS document_no, NULL AS reference_no,
                0::numeric AS debit, net_amount AS credit, purchase_invoice_register_code AS seq
           FROM purchasemgmt.purchase_invoice_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'
         UNION ALL
         SELECT purchase_returns_date, 'purchase_return', id, purchase_returns_no, NULL, net_amount, 0, purchase_returns_register_code
           FROM purchasemgmt.purchase_returns_register WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted'
         UNION ALL
         SELECT payment_date, 'supplier_payment', id, payment_no, reference_no, amount, 0, supplier_payment_code
           FROM purchasemgmt.supplier_payment WHERE business_id = $1 AND account_master_id = $2 AND status = 'posted') e
        WHERE e.entry_date BETWEEN $3::date AND $4::date ORDER BY e.entry_date, e.doc_type, e.seq`,
      { bind: [businessId, supplierId, from, to], type: QueryTypes.SELECT },
    );
  }

  private dayBefore(date: string) {
    const d = new Date(`${date}T00:00:00Z`);

    d.setUTCDate(d.getUTCDate() - 1);

    return d.toISOString().slice(0, 10);
  }
}
