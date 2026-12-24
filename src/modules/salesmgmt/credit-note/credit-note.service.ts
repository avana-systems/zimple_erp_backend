import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { SalesContextService } from '../sales-document/sales-context.service';
import { CreateCreditNoteDto, CreditNoteQueryDto } from './credit-note.dto';
import { CreditNoteModel } from './credit-note.model';

export interface IssueCreditNote {
  customer_master_id: string | null;
  location_master_id: string;
  date: string;
  reason: string;
  amount: string;
  source_doc_type: 'sales_return' | 'manual' | 'adjustment';
  source_doc_id: string | null;
  /** Overrides sales_setting.credit_note_validity_days. */
  validity_days?: number;
}

/** Credit notes / sales adjustments (SRD 3.22): store credit redeemed as a payment mode at the POS. */
@Injectable()
export class CreditNoteService {
  constructor(
    @InjectModel(CreditNoteModel) private readonly notes: typeof CreditNoteModel,
    private readonly sales: SalesContextService,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: CreditNoteQueryDto) {
    const w = new SqlWhere('n.business_id = $1', businessId)
      .add('n.customer_master_id = ?', q.customer_master_id)
      .add('n.location_master_id = ?', q.location_master_id)
      .add('n.status = ?', q.status)
      .add('n.source_doc_type = ?', q.source_doc_type)
      .add('n.credit_note_date >= ?::date', q.from)
      .add('n.credit_note_date <= ?::date', q.to)
      .add('n.credit_note_no ILIKE ?', q.search ? `%${q.search}%` : undefined);

    return sqlPage(
      this.sequelize,
      `SELECT n.*, c.customer_name, c.customer_phone FROM salesmgmt.credit_note n
         LEFT JOIN customermgmt.customer_master c ON c.business_id = n.business_id AND c.id = n.customer_master_id
        WHERE ${w.sql}`,
      w.bind,
      'n.credit_note_date DESC, n.credit_note_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async get(businessId: string, id: string, transaction?: Transaction) {
    const note = await this.notes.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!note) throw new NotFoundException({ message: 'Credit note not found', details: { code: 'CREDIT_NOTE_NOT_FOUND' } });

    return note;
  }

  /** Redemptions of a credit note across bills. */
  async getDetail(businessId: string, id: string) {
    const note = await this.get(businessId, id);
    const redemptions = await this.sequelize.query(
      `SELECT m.sales_register_id, s.bill_num, s.business_date, m.mop_id_amount AS amount, s.status AS bill_status
         FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
        WHERE m.business_id = $1 AND m.credit_note_id = $2 ORDER BY m.created_at`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...note.toJSON(), redemptions };
  }

  /** Manual credit note / goodwill adjustment. */
  create(auth: BusinessAuthUser, dto: CreateCreditNoteDto) {
    return this.sequelize.transaction(async (transaction) => {
      if (dto.customer_master_id) await this.sales.customer(auth.businessId, dto.customer_master_id, transaction);
      await this.context.location(auth.businessId, dto.location_master_id, transaction);
      if (D(dto.amount).lte(0)) throw new BadRequestException({ message: 'Amount must be positive', details: { code: 'INVALID_AMOUNT' } });

      return this.issue(
        auth,
        {
          customer_master_id: dto.customer_master_id ?? null,
          location_master_id: dto.location_master_id,
          date: dto.credit_note_date ?? todayIst(),
          reason: dto.reason,
          amount: dto.amount,
          source_doc_type: dto.source_doc_type ?? 'manual',
          source_doc_id: null,
        },
        transaction,
      );
    });
  }

  /** The number the next credit note will get (not reserved), and its default expiry for a note dated `date`. */
  async peekNext(businessId: string, date: string) {
    const settings = await this.sales.settings(businessId);
    const [{ next }] = await this.sequelize.query<{ next: number }>(
      'SELECT COALESCE(max(credit_note_code), 0)::int + 1 AS next FROM salesmgmt.credit_note WHERE business_id = $1',
      { bind: [businessId], type: QueryTypes.SELECT },
    );
    const validUntil = new Date(`${date}T00:00:00Z`);

    validUntil.setUTCDate(validUntil.getUTCDate() + settings.credit_note_validity_days);

    return {
      credit_note_no_preview: `${settings.credit_note_prefix}/${String(next).padStart(6, '0')}`,
      validity_days: settings.credit_note_validity_days,
      valid_until: validUntil.toISOString().slice(0, 10),
    };
  }

  /** Issues a credit note inside the caller's transaction (sales returns use this). */
  async issue(auth: BusinessAuthUser, i: IssueCreditNote, transaction: Transaction): Promise<CreditNoteModel> {
    const settings = await this.sales.settings(auth.businessId, transaction);
    const code = await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.credit_note', 'credit_note_code', auth.businessId);
    const validUntil = new Date(`${i.date}T00:00:00Z`);

    validUntil.setUTCDate(validUntil.getUTCDate() + (i.validity_days ?? settings.credit_note_validity_days));

    return this.notes.create(
      {
        business_id: auth.businessId,
        credit_note_code: code,
        credit_note_no: `${settings.credit_note_prefix}/${String(code).padStart(6, '0')}`,
        customer_master_id: i.customer_master_id,
        location_master_id: i.location_master_id,
        credit_note_date: i.date,
        reason: i.reason,
        source_doc_type: i.source_doc_type,
        source_doc_id: i.source_doc_id,
        amount: money(i.amount),
        balance: money(i.amount),
        valid_until: validUntil.toISOString().slice(0, 10),
        status: 'open',
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    return this.sequelize.transaction(async (transaction) => {
      const note = await this.get(auth.businessId, id, transaction);

      await this.cancelInTransaction(auth, note, dto.cancel_reason, transaction);

      return note;
    });
  }

  /** Only an unredeemed note can be cancelled. */
  async cancelInTransaction(auth: BusinessAuthUser, note: CreditNoteModel, reason: string, transaction: Transaction) {
    if (note.status === 'cancelled') throw new ConflictException({ message: 'Credit note is already cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });
    if (!D(note.balance).eq(note.amount)) {
      throw new ConflictException({ message: 'Credit note is partly or fully redeemed', details: { code: 'CREDIT_NOTE_REDEEMED', balance: note.balance } });
    }

    await note.update({ status: 'cancelled', balance: '0.00', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: reason, updated_by: auth.actorId }, { transaction });
  }
}
