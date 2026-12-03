import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseGstin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { CreateCustomerMasterDto, CustomerQueryDto, QuickCustomerDto, UpdateCustomerMasterDto } from './customer-master.dto';
import { CustomerMasterModel } from './customer-master.model';

/** Customers (client CustomerMaster): search, quick add at the POS, credit terms and outstanding. */
@Injectable()
export class CustomerMasterService {
  constructor(
    @InjectModel(CustomerMasterModel) private readonly customers: typeof CustomerMasterModel,
    private readonly sequelize: Sequelize,
  ) {}

  /** Customer Search: name, phone (any format), GSTIN or code. */
  list(businessId: string, q: CustomerQueryDto) {
    const phone = q.search ? toE164(q.search) : null;
    const w = new SqlWhere('c.business_id = $1', businessId).add('c.customer_type = ?', q.customer_type).add('c.is_active = ?', q.is_active);

    if (q.search) {
      w.bind.push(`%${q.search}%`, phone ?? '', q.search.toUpperCase(), q.search.trim());
      const n = w.bind.length;

      w.raw(`(c.customer_name ILIKE $${n - 3} OR c.customer_phone = $${n - 2} OR c.customer_phone ILIKE $${n - 3} OR c.customer_gstin = $${n - 1} OR c.customer_master_code::text = $${n})`);
    }

    return sqlPage(
      this.sequelize,
      `SELECT c.*, COALESCE((SELECT sum(s.balance_due) FROM salesmgmt.sales_register s WHERE s.business_id = c.business_id AND s.customer_master_id = c.id AND s.status = 'posted'), 0) AS outstanding
         FROM customermgmt.customer_master c WHERE ${w.sql}`,
      w.bind,
      'c.customer_name',
      q.page,
      q.pageSize,
    );
  }

  async get(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.customers.findOne({ where: { business_id: businessId, id }, transaction });

    if (!row) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });

    return row;
  }

  /** Customer with outstanding bills, open credit notes and recent purchases. */
  async getDetail(businessId: string, id: string) {
    const customer = await this.get(businessId, id);
    const bind = [businessId, id];
    const [outstanding, creditNotes, recent] = await Promise.all([
      this.sequelize.query(
        `SELECT id, bill_num, business_date, total_amount, paid_amount, balance_due FROM salesmgmt.sales_register
          WHERE business_id = $1 AND customer_master_id = $2 AND status = 'posted' AND balance_due > 0 ORDER BY business_date`,
        { bind, type: QueryTypes.SELECT },
      ),
      this.sequelize.query(
        `SELECT id, credit_note_no, credit_note_date, amount, balance, valid_until FROM salesmgmt.credit_note
          WHERE business_id = $1 AND customer_master_id = $2 AND status = 'open' ORDER BY credit_note_date`,
        { bind, type: QueryTypes.SELECT },
      ),
      this.sequelize.query(
        `SELECT id, bill_num, business_date, total_amount, status FROM salesmgmt.sales_register
          WHERE business_id = $1 AND customer_master_id = $2 ORDER BY sale_date_time DESC LIMIT 10`,
        { bind, type: QueryTypes.SELECT },
      ),
    ]);

    return { ...customer.toJSON(), outstanding_bills: outstanding, open_credit_notes: creditNotes, recent_bills: recent };
  }

  create(auth: BusinessAuthUser, dto: CreateCustomerMasterDto) {
    return this.sequelize.transaction(async (transaction) =>
      this.customers.create(
        {
          ...this.normalise(dto),
          business_id: auth.businessId,
          customer_master_code: await nextBusinessCode(this.sequelize, transaction, 'customermgmt.customer_master', 'customer_master_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      ),
    );
  }

  /** Quick Customer Add: returns the existing customer when the phone is already known. */
  async quickAdd(auth: BusinessAuthUser, dto: QuickCustomerDto) {
    const phone = toE164(dto.customer_phone);

    if (!phone) throw new BadRequestException({ message: 'Invalid phone number', details: { code: 'PHONE_INVALID' } });

    const existing = await this.customers.findOne({ where: { business_id: auth.businessId, customer_phone: phone } });

    if (existing) return { ...existing.toJSON(), existing: true };

    return { ...(await this.create(auth, { customer_name: dto.customer_name, customer_phone: dto.customer_phone })).toJSON(), existing: false };
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateCustomerMasterDto) {
    const row = await this.get(auth.businessId, id);

    return row.update({ ...this.normalise(dto), updated_by: auth.actorId });
  }

  private normalise<T extends Partial<CreateCustomerMasterDto>>(dto: T) {
    const out: Record<string, unknown> = { ...dto };

    for (const key of ['customer_phone', 'customer_whatsapp'] as const) {
      if (dto[key]) {
        const e164 = toE164(dto[key]!);

        if (!e164) throw new BadRequestException({ message: `Invalid ${key.replace('customer_', '')} number`, details: { code: 'PHONE_INVALID' } });
        out[key] = e164;
      }
    }
    if (dto.customer_gstin) {
      const parsed = parseGstin(dto.customer_gstin);

      if (!parsed) throw new BadRequestException({ message: 'Invalid GSTIN', details: { code: 'GSTIN_INVALID' } });
      if (dto.customer_state_code && dto.customer_state_code !== parsed.stateCode) {
        throw new BadRequestException({ message: 'GSTIN does not belong to the given state', details: { code: 'GSTIN_STATE_MISMATCH' } });
      }
      out.customer_gstin = parsed.gstin;
      out.customer_state_code = parsed.stateCode;
      out.customer_type = dto.customer_type ?? 'b2b';
    }

    return out;
  }
}
