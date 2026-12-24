import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InjectModel } from '@nestjs/sequelize';
import Decimal from 'decimal.js';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseGstinOrUin } from '../../../common/utils/gst.util';
import { toE164 } from '../../../common/utils/phone.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { CUSTOMER_GROUP_KEY } from '../../accounts/accounts-master/accounts-master.interface';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { ExternalLookupService } from '../../external-lookup/external-lookup.service';
import { CentralDataStateService } from '../../main/central-data-state/central-data-state.service';
import { CustomerLoyaltyService } from '../customer-loyalty/customer-loyalty.service';
import { CustomerNotificationService } from '../customer-notification/customer-notification.service';
import { LookupResult, TaxpayerDetails } from '../../external-lookup/external-lookup.interface';
import { CustomerMasterAuditModel } from './customer-master-audit.model';
import {
  CreateCustomerMasterDto,
  CustomerAuditQueryDto,
  CustomerQueryDto,
  CustomerStatementQueryDto,
  CustomerSupplyTypeQueryDto,
  QuickCustomerDto,
  UpdateCustomerMasterDto,
} from './customer-master.dto';
import {
  CREDIT_PERIOD_PRESETS,
  CUSTOMER_TIERS,
  CUSTOMER_TYPES,
  CreditHealth,
  CustomerAuditAction,
  CustomerAuditChanges,
  CustomerAuditEntry,
  CustomerGstinCheck,
  CustomerGstinVerification,
  CustomerSupplyType,
  CustomerStatement,
  CustomerSummary,
  StatementEntry,
  StatementEntryType,
  ICustomerMaster,
} from './customer-master.interface';
import { CustomerMasterModel } from './customer-master.model';

type CustomerInput = Partial<CreateCustomerMasterDto> & { is_active?: boolean };

const bad = (message: string, code: string, field?: string) => new BadRequestException({ message, details: { code, ...(field && { field }) } });

/** Columns left out of the change history (bookkeeping, or changed only through their own ledgers). */
const AUDIT_IGNORED = new Set(['business_id', 'id', 'created_at', 'updated_at', 'created_by', 'updated_by', 'version', 'customer_loyalty_points']);
/** Decimal columns: '300000' and '300000.00' are the same value. */
const AUDIT_DECIMALS = new Set(['customer_credit_limit', 'customer_glos_lat', 'customer_glos_lang']);

type GstinCheckColumns = Pick<
  ICustomerMaster,
  'customer_gstin_status' | 'customer_gstin_taxpayer_type' | 'customer_gstin_legal_name' | 'customer_gstin_verified_at'
>;

/**
 * Customers (client CustomerMaster) for the Create & Edit Customer screen: directory search, quick add at the POS,
 * a credit ledger under Sundry Debtors for credit customers, and the live credit health snapshot.
 */
@Injectable()
export class CustomerMasterService {
  constructor(
    @InjectModel(CustomerMasterModel) private readonly customers: typeof CustomerMasterModel,
    @InjectModel(CustomerMasterAuditModel) private readonly audits: typeof CustomerMasterAuditModel,
    private readonly accounts: AccountsMasterService,
    private readonly states: CentralDataStateService,
    private readonly externalLookups: ExternalLookupService,
    private readonly customerNotifications: CustomerNotificationService,
    private readonly loyalty: CustomerLoyaltyService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------- directory ----------

  /** Customer Directory search: name, phone (any format), GSTIN or code; tabs by type and credit. */
  list(businessId: string, q: CustomerQueryDto) {
    const phone = q.search ? toE164(q.search) : null;
    const w = new SqlWhere('c.business_id = $1', businessId)
      .add('c.customer_type = ?', q.customer_type)
      .add('c.customer_allow_credit = ?', q.credit_active)
      .add('c.customer_location_id = ?', q.customer_location_id)
      .add('c.is_active = ?', q.is_active);

    if (q.search) {
      w.bind.push(`%${q.search}%`, phone ?? '', q.search.toUpperCase(), q.search.trim());
      const n = w.bind.length;

      w.raw(
        `(c.customer_name ILIKE $${n - 3} OR c.customer_contact_person ILIKE $${n - 3} OR c.customer_phone = $${n - 2} ` +
          `OR c.customer_phone ILIKE $${n - 3} OR c.customer_gstin = $${n - 1} OR c.customer_master_code::text = $${n})`,
      );
    }

    return sqlPage(
      this.sequelize,
      `SELECT c.*, l.location_master_code, l.location_name,
              COALESCE((SELECT sum(s.balance_due) FROM salesmgmt.sales_register s
                         WHERE s.business_id = c.business_id AND s.customer_master_id = c.id AND s.status = 'posted'), 0) AS outstanding
         FROM customermgmt.customer_master c
         LEFT JOIN mastercreations.location_master l ON l.business_id = c.business_id AND l.id = c.customer_location_id
        WHERE ${w.sql}`,
      w.bind,
      'c.customer_name',
      q.page,
      q.pageSize,
    );
  }

  /** Counts for the directory tabs (active customers). */
  async summary(businessId: string): Promise<CustomerSummary> {
    const [row] = await this.sequelize.query<CustomerSummary>(
      `SELECT count(*)::int AS all,
              count(*) FILTER (WHERE customer_type = 'b2b_wholesale')::int AS b2b_wholesale,
              count(*) FILTER (WHERE customer_type = 'b2c_retail')::int AS b2c_retail,
              count(*) FILTER (WHERE customer_type = 'institutional')::int AS institutional,
              count(*) FILTER (WHERE customer_allow_credit)::int AS credit_active
         FROM customermgmt.customer_master WHERE business_id = $1 AND is_active`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );

    return row;
  }

  /** Dropdown values for the screen. */
  options() {
    return { customer_types: CUSTOMER_TYPES, customer_tiers: CUSTOMER_TIERS, credit_period_presets: CREDIT_PERIOD_PRESETS };
  }

  /** GSTIN / UIN field: validates it, returns state and PAN, and any customer already using it. */
  async checkGstin(businessId: string, raw: string): Promise<CustomerGstinCheck> {
    const parsed = parseGstinOrUin(raw);

    if (!parsed) throw bad('Invalid GSTIN / UIN', 'GSTIN_INVALID', 'customer_gstin');

    const [state, existing, portal] = await Promise.all([
      this.states.findByCode(parsed.stateCode),
      this.customers.findOne({
        where: { business_id: businessId, customer_gstin: parsed.id },
        attributes: ['id', 'customer_master_code', 'customer_name'],
      }),
      this.externalLookups.taxpayer(parsed.id),
    ]);

    return {
      id: parsed.id,
      kind: parsed.kind,
      valid: true,
      state_code: parsed.stateCode,
      state_name: state?.state_name ?? null,
      pan: parsed.pan,
      existing_customer: existing && { id: existing.id, customer_master_code: existing.customer_master_code, customer_name: existing.customer_name },
      portal_configured: portal.configured,
      portal_details: portal.details,
    };
  }

  // ---------- Ledger Statement ----------

  /**
   * Customer ledger statement (bill-wise receivables): bills are debits; payments at billing, later receipts and
   * returns that cleared a balance are credits. Credit-note redemptions count as payments; a return refunded by
   * credit note or cash does not change what the customer owes. Cancelled bills and returns are left out.
   */
  async statement(businessId: string, id: string, q: CustomerStatementQueryDto): Promise<CustomerStatement> {
    const customer = await this.get(businessId, id);
    const [{ time_zone: tz, today }] = await this.sequelize.query<{ time_zone: string; today: string }>(
      `SELECT time_zone, to_char((now() AT TIME ZONE time_zone)::date, 'YYYY-MM-DD') AS today FROM mastercreations.business_master WHERE id = $1`,
      { bind: [businessId], type: QueryTypes.SELECT },
    );
    const to = q.to ?? today;
    const from = q.from ?? `${Number(to.slice(5, 7)) >= 4 ? to.slice(0, 4) : Number(to.slice(0, 4)) - 1}-04-01`;

    if (from > to) throw bad('from is after to', 'DATE_RANGE_INVALID', 'from');

    const bind = [businessId, id, tz, to];
    const [rows, [{ outstanding }], creditNotes] = await Promise.all([
      this.sequelize.query<{ entry_date: string; sort_ts: Date; entry_type: StatementEntryType; reference: string | null; document_id: string; particulars: string; debit: string; credit: string }>(
        `SELECT * FROM (
           SELECT to_char(s.business_date, 'YYYY-MM-DD') AS entry_date, s.sale_date_time AS sort_ts, 'bill' AS entry_type,
                  s.bill_num AS reference, s.id AS document_id, 'Sales bill' AS particulars, s.total_amount AS debit, 0::numeric AS credit
             FROM salesmgmt.sales_register s
            WHERE s.business_id = $1 AND s.customer_master_id = $2 AND s.status = 'posted'
           UNION ALL
           SELECT to_char(CASE WHEN m.is_collection THEN (m.created_at AT TIME ZONE $3)::date ELSE s.business_date END, 'YYYY-MM-DD'),
                  CASE WHEN m.is_collection THEN m.created_at ELSE s.sale_date_time END,
                  CASE WHEN m.is_collection THEN 'receipt' ELSE 'payment' END,
                  s.bill_num, s.id, p.mop_name || CASE WHEN m.is_collection THEN ' received' ELSE ' at billing' END, 0, m.mop_id_amount
             FROM salesmgmt.sales_register_mop m
             JOIN salesmgmt.sales_register s ON s.business_id = m.business_id AND s.id = m.sales_register_id
             JOIN accounts.mode_of_payment p ON p.business_id = m.business_id AND p.id = m.mode_of_payment_id
            WHERE s.business_id = $1 AND s.customer_master_id = $2 AND s.status = 'posted'
           UNION ALL
           SELECT to_char(r.business_date, 'YYYY-MM-DD'), r.created_at, 'return', r.return_bill_num, r.id,
                  'Sales return against ' || coalesce(r.bill_num, s.bill_num), 0, r.total_amount - r.refunded_amount
             FROM salesmgmt.sales_return_register r
             JOIN salesmgmt.sales_register s ON s.business_id = r.business_id AND s.id = r.sales_register_id
            WHERE r.business_id = $1 AND s.customer_master_id = $2 AND r.status = 'posted' AND s.status = 'posted'
              AND r.total_amount > r.refunded_amount
         ) e
         WHERE e.entry_date <= $4
         ORDER BY e.entry_date, e.sort_ts, CASE e.entry_type WHEN 'bill' THEN 0 ELSE 1 END`,
        { bind, type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ outstanding: string }>(
        `SELECT COALESCE(sum(balance_due), 0) AS outstanding FROM salesmgmt.sales_register WHERE business_id = $1 AND customer_master_id = $2 AND status = 'posted'`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ credit_note_no: string; balance: string; valid_until: string | null }>(
        `SELECT credit_note_no, balance, to_char(valid_until, 'YYYY-MM-DD') AS valid_until FROM salesmgmt.credit_note
          WHERE business_id = $1 AND customer_master_id = $2 AND status = 'open' ORDER BY credit_note_date`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
    ]);

    let balance = new Decimal(0);
    let totalDebit = new Decimal(0);
    let totalCredit = new Decimal(0);
    const entries: StatementEntry[] = [];

    for (const row of rows) {
      balance = balance.plus(row.debit).minus(row.credit);

      if (row.entry_date < from) continue;

      totalDebit = totalDebit.plus(row.debit);
      totalCredit = totalCredit.plus(row.credit);
      entries.push({
        entry_date: row.entry_date,
        entry_type: row.entry_type,
        reference: row.reference,
        document_id: row.document_id,
        particulars: row.particulars,
        debit: new Decimal(row.debit).toFixed(2),
        credit: new Decimal(row.credit).toFixed(2),
        balance: balance.toFixed(2),
      });
    }

    const opening = balance.minus(totalDebit).plus(totalCredit);

    return {
      customer: {
        id: customer.id,
        customer_master_code: customer.customer_master_code,
        customer_name: customer.customer_name,
        customer_gstin: customer.customer_gstin,
        customer_phone: customer.customer_phone,
      },
      from,
      to,
      opening_balance: opening.toFixed(2),
      total_debit: totalDebit.toFixed(2),
      total_credit: totalCredit.toFixed(2),
      closing_balance: balance.toFixed(2),
      outstanding_now: new Decimal(outstanding).toFixed(2),
      entries,
      open_credit_notes: creditNotes.map((n) => ({ ...n, balance: new Decimal(n.balance).toFixed(2) })),
    };
  }

  /**
   * The statement as a WhatsApp text (used by "WhatsApp Statement" and the monthly statement job), plus the
   * Gupshup template params: [customer name, business name, period, closing balance].
   */
  async statementMessage(businessId: string, id: string, q: CustomerStatementQueryDto) {
    const customer = await this.get(businessId, id);
    const st = await this.statement(businessId, id, q);
    const [{ business_name }] = await this.sequelize.query<{ business_name: string }>(
      'SELECT business_name FROM mastercreations.business_master WHERE id = $1',
      { bind: [businessId], type: QueryTypes.SELECT },
    );
    const inr = (v: string) => `₹${new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2 }).format(Number(v))}`;
    const recent = st.entries.slice(-10).map((e) => `${e.entry_date}  ${e.reference ?? ''}  ${e.particulars}  ${Number(e.debit) ? `Dr ${inr(e.debit)}` : `Cr ${inr(e.credit)}`}`);
    const text = [
      `${business_name}: account statement`,
      `${st.customer.customer_name} (Customer #${st.customer.customer_master_code})`,
      `Period ${st.from} to ${st.to}`,
      '',
      `Opening balance: ${inr(st.opening_balance)}`,
      `Bills: ${inr(st.total_debit)}`,
      `Payments & returns: ${inr(st.total_credit)}`,
      `Closing balance: ${inr(st.closing_balance)}`,
      ...(recent.length ? ['', st.entries.length > 10 ? 'Last 10 entries:' : 'Entries:', ...recent] : []),
      ...(st.open_credit_notes.length ? ['', `Open credit notes: ${st.open_credit_notes.map((n) => `${n.credit_note_no} ${inr(n.balance)}`).join(', ')}`] : []),
      ...(customer.customer_loyalty_points ? ['', `Loyalty points: ${customer.customer_loyalty_points}`] : []),
    ].join('\n');

    return {
      customer,
      statement: st,
      text,
      templateParams: [st.customer.customer_name, business_name, `${st.from} to ${st.to}`, inr(st.closing_balance)],
    };
  }

  /** "WhatsApp Statement": a text summary of the statement sent to the customer's WhatsApp number, recorded in the message log. */
  async sendStatementOnWhatsApp(auth: BusinessAuthUser, id: string, q: CustomerStatementQueryDto) {
    const customer = await this.get(auth.businessId, id);

    if (!customer.customer_whatsapp) throw bad('The customer has no WhatsApp number', 'WHATSAPP_MISSING', 'customer_whatsapp');

    const { statement: st, text, templateParams } = await this.statementMessage(auth.businessId, id, q);
    const outcome = await this.customerNotifications.send({
      businessId: auth.businessId,
      customerId: id,
      type: 'statement',
      periodKey: `manual:${new Date().toISOString()}:${randomUUID().slice(0, 8)}`,
      to: customer.customer_whatsapp,
      text,
      template: { key: 'customer_statement', params: templateParams },
      actorId: auth.actorId,
    });

    if (outcome.status === 'failed') {
      throw new ServiceUnavailableException({ message: 'WhatsApp message could not be sent; try again', details: { code: 'NOTIFICATION_FAILED' } });
    }

    return {
      channel: 'whatsapp' as const,
      provider: outcome.provider,
      status: outcome.status,
      provider_message_id: outcome.provider_message_id,
      log_id: outcome.log_id,
      sent_to: customer.customer_whatsapp,
      from: st.from,
      to: st.to,
      closing_balance: st.closing_balance,
      entries: st.entries.length,
      message: text,
    };
  }

  // ---------- one customer ----------

  async get(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.customers.findOne({ where: { business_id: businessId, id }, transaction });

    if (!row) throw new NotFoundException({ message: 'Customer not found', details: { code: 'CUSTOMER_NOT_FOUND' } });

    return row;
  }

  /**
   * Edit screen: the customer plus the header (origin, created/updated by, last activity), the credit ledger,
   * the live credit health snapshot, the GST supply type, outstanding bills, open credit notes and recent bills.
   */
  async getDetail(businessId: string, id: string) {
    const customer = await this.get(businessId, id);
    const bind = [businessId, id];
    const select = <T extends object>(sql: string, b: unknown[] = bind) => this.sequelize.query<T>(sql, { bind: b, type: QueryTypes.SELECT });

    const [outstanding, creditNotes, recent, [origin], [lastActivity], actors, [ledger], [overdue], loyalty] = await Promise.all([
      select(
        `SELECT id, bill_num, business_date, total_amount, paid_amount, balance_due FROM salesmgmt.sales_register
          WHERE business_id = $1 AND customer_master_id = $2 AND status = 'posted' AND balance_due > 0 ORDER BY business_date`,
      ),
      select(
        `SELECT id, credit_note_no, credit_note_date, amount, balance, valid_until FROM salesmgmt.credit_note
          WHERE business_id = $1 AND customer_master_id = $2 AND status = 'open' ORDER BY credit_note_date`,
      ),
      select(
        `SELECT id, bill_num, business_date, total_amount, status FROM salesmgmt.sales_register
          WHERE business_id = $1 AND customer_master_id = $2 ORDER BY sale_date_time DESC LIMIT 10`,
      ),
      select<{ id: string; location_master_code: number; location_name: string; state_code: string }>(
        `SELECT id, location_master_code, location_name, state_code FROM mastercreations.location_master WHERE business_id = $1 AND id = $2`,
        [businessId, customer.customer_location_id],
      ),
      select(
        `SELECT s.sale_date_time, s.bill_num, cm.counter_name, l.location_name
           FROM salesmgmt.sales_register s
           LEFT JOIN salesmgmt.counter_master cm ON cm.business_id = s.business_id AND cm.id = s.counter_master_id
           LEFT JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
          WHERE s.business_id = $1 AND s.customer_master_id = $2 ORDER BY s.sale_date_time DESC LIMIT 1`,
      ),
      this.actorNames(businessId, [customer.created_by, customer.updated_by]),
      select<{ id: string; accounts_master_code: number; acc_name: string }>(
        `SELECT id, accounts_master_code, acc_name FROM accounts.accounts_master WHERE business_id = $1 AND id = $2`,
        [businessId, customer.customer_account_id],
      ),
      // Overdue = past bill date + credit days, against today in the business's time zone (the DB clock is UTC,
      // so current_date would be a day behind IST until 05:30). Bills carry no due date, so the customer's
      // current credit period applies to old bills too.
      select<{ count: number; amount: string }>(
        `SELECT count(*)::int AS count, COALESCE(sum(s.balance_due), 0) AS amount
           FROM salesmgmt.sales_register s
           JOIN mastercreations.business_master b ON b.id = s.business_id
          WHERE s.business_id = $1 AND s.customer_master_id = $2 AND s.status = 'posted' AND s.balance_due > 0
            AND s.business_date + $3::int < (now() AT TIME ZONE b.time_zone)::date`,
        [...bind, customer.customer_credit_days ?? 0],
      ),
      this.loyalty.summary(businessId, id),
    ]);

    const outstandingTotal = (outstanding as { balance_due: string }[]).reduce((sum, b) => sum.plus(b.balance_due), new Decimal(0));

    return {
      ...customer.toJSON(),
      origin_location: origin ?? null,
      created_by_name: actors.get(customer.created_by ?? '') ?? null,
      updated_by_name: actors.get(customer.updated_by ?? '') ?? null,
      // Footer "Audit Log: Last updated … by …": a customer never edited shows its creation.
      last_updated_at: customer.updated_at,
      last_updated_by_name: actors.get(customer.updated_by ?? customer.created_by ?? '') ?? null,
      last_activity: lastActivity ?? null,
      // Section 05 "Loyalty Tier & Rewards": tier badge, points and their rupee value at the billing counter.
      loyalty: {
        tier: customer.customer_tier,
        tier_label: CUSTOMER_TIERS.find((t) => t.value === customer.customer_tier)?.label ?? customer.customer_tier,
        points: loyalty.points,
        redeemable_value: loyalty.value,
        can_redeem: loyalty.can_redeem,
        program_enabled: loyalty.settings.is_enabled,
        birthday_multiplier: loyalty.settings.birthday_multiplier,
      },
      credit_account: ledger ?? null,
      credit_health: this.creditHealth(customer, outstandingTotal, overdue),
      supply_type: !origin || !customer.customer_state_code ? null : origin.state_code === customer.customer_state_code ? 'intra_state' : 'inter_state',
      outstanding_bills: outstanding,
      open_credit_notes: creditNotes,
      recent_bills: recent,
    };
  }

  /** "Live Credit Health Snapshot". */
  private creditHealth(customer: CustomerMasterModel, outstanding: Decimal, overdue: { count: number; amount: string }): CreditHealth {
    const limit = customer.customer_credit_limit ? new Decimal(customer.customer_credit_limit) : null;
    const utilization = limit && limit.gt(0) ? outstanding.div(limit).times(100).toDecimalPlaces(1).toNumber() : null;

    let status: CreditHealth['status'] = 'healthy';

    if (!customer.customer_allow_credit) status = 'credit_disabled';
    else if (limit && outstanding.gt(limit)) status = 'over_limit';
    else if (overdue.count > 0) status = 'overdue';
    else if (utilization !== null && utilization >= 80) status = 'warning';

    return {
      allow_credit: customer.customer_allow_credit,
      credit_limit: limit?.toFixed(2) ?? null,
      current_outstanding: outstanding.toFixed(2),
      available_credit: limit ? Decimal.max(limit.minus(outstanding), 0).toFixed(2) : null,
      utilization_pct: utilization,
      overdue_invoices: overdue.count,
      overdue_amount: new Decimal(overdue.amount).toFixed(2),
      credit_days: customer.customer_credit_days ?? 0,
      status,
    };
  }

  /** Names of owners / employees by id (created_by / updated_by hold either). */
  private async actorNames(businessId: string, ids: (string | null)[]): Promise<Map<string, string>> {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];

    if (!wanted.length) return new Map();

    const rows = await this.sequelize.query<{ id: string; name: string }>(
      `SELECT id, trim(first_name || ' ' || coalesce(last_name, '')) AS name FROM mastercreations.owner_master WHERE id = ANY($2::uuid[])
       UNION ALL
       SELECT id, trim(first_name || ' ' || coalesce(last_name, '')) FROM mastercreations.employee_master
        WHERE business_id = $1 AND id = ANY($2::uuid[])`,
      { bind: [businessId, wanted], type: QueryTypes.SELECT },
    );

    return new Map(rows.map((r) => [r.id, r.name]));
  }

  // ---------- create / update ----------

  async create(auth: BusinessAuthUser, dto: CreateCustomerMasterDto) {
    // The GST portal is called before the transaction, so a slow provider does not hold the business code lock.
    const gstinCheck = await this.portalCheck(dto.customer_gstin, null);

    return this.sequelize.transaction(async (transaction) => {
      const values = await this.resolve(auth.businessId, dto, null, transaction);
      const customer = await this.customers.create(
        {
          ...values,
          ...(values.customer_gstin ? gstinCheck : null),
          business_id: auth.businessId,
          customer_master_code: await nextBusinessCode(this.sequelize, transaction, 'customermgmt.customer_master', 'customer_master_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );

      await this.syncCreditLedger(auth, customer, transaction);
      await this.recordAudit(auth, customer, 'create', {}, transaction);

      return customer;
    });
  }

  /** Quick Customer Add: returns the existing customer when the phone is already known. */
  async quickAdd(auth: BusinessAuthUser, dto: QuickCustomerDto) {
    const phone = toE164(dto.customer_phone);

    if (!phone) throw bad('Invalid phone number', 'PHONE_INVALID', 'customer_phone');

    const existing = await this.customers.findOne({ where: { business_id: auth.businessId, customer_phone: phone } });

    if (existing) return { ...existing.toJSON(), existing: true };

    const created = await this.sequelize.transaction(async (transaction) => {
      const customer = await this.customers.create(
        {
          ...(await this.resolve(auth.businessId, { customer_name: dto.customer_name, customer_phone: phone, customer_type: 'b2c_retail' }, null, transaction)),
          business_id: auth.businessId,
          customer_master_code: await nextBusinessCode(this.sequelize, transaction, 'customermgmt.customer_master', 'customer_master_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );

      await this.recordAudit(auth, customer, 'quick_add', {}, transaction);

      return customer;
    });

    return { ...created.toJSON(), existing: false };
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateCustomerMasterDto) {
    const saved = await this.get(auth.businessId, id);
    const gstinCheck = await this.portalCheck(dto.customer_gstin, saved.customer_gstin);

    return this.sequelize.transaction(async (transaction) => {
      const customer = await this.get(auth.businessId, id, transaction);
      const before = { ...customer.get() } as Record<string, unknown>;
      const values = await this.resolve(auth.businessId, dto, customer, transaction);
      const gstinChanged = values.customer_gstin !== undefined && values.customer_gstin !== customer.customer_gstin;
      // A new GSTIN takes the portal answer, or forgets the old GSTIN's check when it could not be checked.
      const gstinColumns = gstinChanged ? (values.customer_gstin && gstinCheck) || this.emptyGstinCheck() : {};

      await customer.update({ ...values, ...gstinColumns, updated_by: auth.actorId }, { transaction });
      await this.syncCreditLedger(auth, customer, transaction);
      await this.recordAudit(auth, customer, 'update', before, transaction);

      return customer;
    });
  }

  // ---------- GSTIN portal check ----------

  /**
   * Portal answer for a GSTIN about to be saved, or null when it is unchanged, invalid (resolve reports that),
   * or could not be checked (no provider connected, or the provider did not answer).
   */
  private async portalCheck(raw: string | undefined, saved: string | null): Promise<GstinCheckColumns | null> {
    const parsed = raw ? parseGstinOrUin(raw) : null;

    if (!parsed || parsed.id === saved) return null;

    return this.toGstinColumns(await this.externalLookups.taxpayer(parsed.id));
  }

  private toGstinColumns(result: LookupResult<TaxpayerDetails>): GstinCheckColumns | null {
    if (!result.configured || !result.details) return null;

    return {
      customer_gstin_status: result.details.status,
      customer_gstin_taxpayer_type: result.details.taxpayer_type,
      customer_gstin_legal_name: result.details.legal_name,
      customer_gstin_verified_at: new Date(),
    };
  }

  private emptyGstinCheck(): GstinCheckColumns {
    return { customer_gstin_status: null, customer_gstin_taxpayer_type: null, customer_gstin_legal_name: null, customer_gstin_verified_at: null };
  }

  /**
   * "GSTIN Verified & Active": checks the saved GSTIN / UIN on the GST portal again and stores the answer.
   * Without a connected provider (or no answer) nothing changes and checked is false.
   */
  async verifyGstin(auth: BusinessAuthUser, id: string): Promise<CustomerGstinVerification> {
    const saved = await this.get(auth.businessId, id);

    if (!saved.customer_gstin) throw bad('The customer has no GSTIN / UIN', 'GSTIN_MISSING', 'customer_gstin');

    const portal = await this.externalLookups.taxpayer(saved.customer_gstin);
    const columns = this.toGstinColumns(portal);
    const customer = !columns
      ? saved
      : await this.sequelize.transaction(async (transaction) => {
          const row = await this.get(auth.businessId, id, transaction);
          const before = { ...row.get() } as Record<string, unknown>;

          // silent: a re-check is not an edit of the profile, so "last updated" stays as it was.
          await row.update(columns, { transaction, silent: true });
          await this.recordAudit(auth, row, 'gstin_verify', before, transaction);

          return row;
        });

    return {
      portal_configured: portal.configured,
      provider: portal.provider,
      checked: !!columns,
      customer_gstin: customer.customer_gstin!,
      customer_gstin_status: customer.customer_gstin_status,
      customer_gstin_taxpayer_type: customer.customer_gstin_taxpayer_type,
      customer_gstin_legal_name: customer.customer_gstin_legal_name,
      customer_gstin_verified_at: customer.customer_gstin_verified_at,
      is_active_taxpayer: customer.customer_gstin_status ? customer.customer_gstin_status.toLowerCase() === 'active' : null,
      portal_details: portal.details,
    };
  }

  // ---------- form helpers ----------

  /** "Customer Code: Auto-generated" on a new form. A preview only: the code is assigned when the customer is saved. */
  async nextCode(businessId: string): Promise<{ next_customer_master_code: number }> {
    const [row] = await this.sequelize.query<{ next: number }>(
      'SELECT COALESCE(MAX(customer_master_code), 0) + 1 AS next FROM customermgmt.customer_master WHERE business_id = $1',
      { bind: [businessId], type: QueryTypes.SELECT },
    );

    return { next_customer_master_code: Number(row.next) };
  }

  /** "Place of Supply Rules": same state as the originating branch → CGST+SGST, otherwise IGST. */
  async supplyType(businessId: string, q: CustomerSupplyTypeQueryDto): Promise<CustomerSupplyType> {
    let stateCode = q.state_code;

    if (q.customer_gstin) {
      const parsed = parseGstinOrUin(q.customer_gstin);

      if (!parsed) throw bad('Invalid GSTIN / UIN (format or check digit)', 'GSTIN_INVALID', 'customer_gstin');
      if (stateCode && stateCode !== parsed.stateCode) throw bad('State differs from the GSTIN / UIN state code', 'GSTIN_STATE_MISMATCH', 'state_code');
      stateCode = parsed.stateCode;
    }

    const [[location], state] = await Promise.all([
      this.sequelize.query<{ state_code: string | null }>('SELECT state_code FROM mastercreations.location_master WHERE business_id = $1 AND id = $2', {
        bind: [businessId, q.location_id],
        type: QueryTypes.SELECT,
      }),
      this.states.findByCode(stateCode!),
    ]);

    if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'location_id' } });
    if (!location.state_code) throw bad('The location has no state set', 'LOCATION_STATE_MISSING', 'location_id');
    if (!state) throw bad('Unknown GST state code', 'STATE_UNKNOWN', 'state_code');

    const intra = location.state_code === stateCode;

    return {
      origin_location_id: q.location_id,
      origin_state_code: location.state_code,
      place_of_supply_state_code: stateCode!,
      place_of_supply_state_name: state.state_name ?? null,
      supply_type: intra ? 'intra_state' : 'inter_state',
      tax_split: intra ? 'CGST+SGST' : 'IGST',
      label: intra ? 'Intra-State CGST+SGST' : 'Inter-State IGST',
    };
  }

  // ---------- audit ----------

  /** "View / Audit": the customer's change history, newest first. */
  async auditTrail(businessId: string, id: string, q: CustomerAuditQueryDto) {
    await this.get(businessId, id);

    const page = await sqlPage<Omit<CustomerAuditEntry, 'created_by_name' | 'changed_fields'>>(
      this.sequelize,
      `SELECT a.id, a.action, a.customer_version, a.changes, a.created_at, a.created_by
         FROM customermgmt.customer_master_audit a
        WHERE a.business_id = $1 AND a.customer_master_id = $2`,
      [businessId, id],
      'a.created_at DESC, a.customer_version DESC NULLS LAST',
      q.page,
      q.pageSize,
    );
    const names = await this.actorNames(businessId, page.data.map((r) => r.created_by));

    return {
      ...page,
      data: page.data.map(
        (r): CustomerAuditEntry => ({ ...r, changed_fields: Object.keys(r.changes ?? {}), created_by_name: names.get(r.created_by ?? '') ?? null }),
      ),
    };
  }

  /** Writes one history row with the fields that differ from `before` ({} for a new customer); an update that changed nothing is not recorded. */
  private async recordAudit(
    auth: BusinessAuthUser,
    customer: CustomerMasterModel,
    action: CustomerAuditAction,
    before: Record<string, unknown>,
    transaction: Transaction,
  ): Promise<void> {
    const after = customer.get() as unknown as Record<string, unknown>;
    const changes: CustomerAuditChanges = {};
    const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v === undefined ? null : v);

    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (AUDIT_IGNORED.has(key)) continue;

      const from = norm(before[key]);
      const to = norm(after[key]);
      const same =
        AUDIT_DECIMALS.has(key) && from !== null && to !== null ? new Decimal(from as string).eq(to as string) : JSON.stringify(from) === JSON.stringify(to);

      if (!same) changes[key] = { from, to };
    }

    if (action === 'update' && !Object.keys(changes).length) return;

    await this.audits.create(
      {
        business_id: auth.businessId,
        customer_master_id: customer.id,
        action,
        customer_version: customer.version ?? null,
        changes,
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  /**
   * Normalises the input and applies the rules that span fields, against the saved customer on update:
   * phones → E.164; WhatsApp mirrors the phone when "same"; GSTIN/UIN → state; B2B needs a GSTIN, a UIN only
   * suits Institutional; credit customers need a limit; the originating location must belong to the business.
   */
  private async resolve(
    businessId: string,
    dto: CustomerInput,
    current: CustomerMasterModel | null,
    transaction: Transaction,
  ): Promise<Partial<ICustomerMaster>> {
    const out: Partial<ICustomerMaster> = { ...(dto as Partial<ICustomerMaster>) };
    const isCreate = !current;

    // phone & WhatsApp
    if (dto.customer_phone !== undefined) {
      const phone = toE164(dto.customer_phone);

      if (!phone) throw bad('Invalid phone number', 'PHONE_INVALID', 'customer_phone');
      out.customer_phone = phone;
    }

    const phone = out.customer_phone ?? current?.customer_phone ?? null;
    const whatsapp = dto.customer_whatsapp ? toE164(dto.customer_whatsapp) : null;

    if (dto.customer_whatsapp && !whatsapp) throw bad('Invalid WhatsApp number', 'PHONE_INVALID', 'customer_whatsapp');

    // An explicit flag wins; a number on its own decides by whether it is the phone; else keep the saved flag.
    const same = dto.customer_is_whatsapp_same ?? (whatsapp ? whatsapp === phone : (current?.customer_is_whatsapp_same ?? true));

    out.customer_is_whatsapp_same = same;
    out.customer_whatsapp = same ? phone : (whatsapp ?? current?.customer_whatsapp ?? null);

    if (!same && !out.customer_whatsapp) {
      throw bad('WhatsApp number is required when it is not the same as the phone', 'WHATSAPP_REQUIRED', 'customer_whatsapp');
    }

    // GSTIN / UIN and place of supply
    let idKind: 'gstin' | 'uin' | null = current?.customer_gstin ? (parseGstinOrUin(current.customer_gstin)?.kind ?? null) : null;

    if (dto.customer_gstin !== undefined) {
      if (!dto.customer_gstin) {
        out.customer_gstin = null;
        idKind = null;
      } else {
        const parsed = parseGstinOrUin(dto.customer_gstin);

        if (!parsed) throw bad('Invalid GSTIN / UIN (format or check digit)', 'GSTIN_INVALID', 'customer_gstin');
        if (dto.customer_state_code && dto.customer_state_code !== parsed.stateCode) {
          throw bad('State differs from the GSTIN / UIN state code', 'GSTIN_STATE_MISMATCH', 'customer_state_code');
        }

        out.customer_gstin = parsed.id;
        out.customer_state_code = parsed.stateCode;
        idKind = parsed.kind;
      }
    }

    const type = out.customer_type ?? current?.customer_type ?? 'b2c_retail';
    const gstin = out.customer_gstin !== undefined ? out.customer_gstin : (current?.customer_gstin ?? null);

    out.customer_type = type;

    if (isCreate || dto.customer_type !== undefined || dto.customer_gstin !== undefined) {
      if (type === 'b2b_wholesale' && !gstin) throw bad('B2B Wholesale customers need a GSTIN', 'GSTIN_REQUIRED', 'customer_gstin');
      if (idKind === 'uin' && type !== 'institutional') throw bad('A UIN is only valid for Institutional / Govt customers', 'UIN_NOT_ALLOWED', 'customer_gstin');
    }

    if (out.customer_state_code) await this.states.assertExists(out.customer_state_code);

    // phone and GSTIN are unique per business: name the customer that has them (the DB index still backs this up)
    for (const [field, value, code] of [
      ['customer_phone', out.customer_phone, 'CUSTOMER_PHONE_TAKEN'],
      ['customer_gstin', out.customer_gstin, 'CUSTOMER_GSTIN_TAKEN'],
    ] as const) {
      if (!value || value === current?.[field]) continue;

      const other = await this.customers.findOne({
        where: { business_id: businessId, [field]: value },
        attributes: ['id', 'customer_master_code', 'customer_name'],
        transaction,
      });

      if (other) {
        throw new ConflictException({
          message: `${field === 'customer_phone' ? 'Phone' : 'GSTIN / UIN'} already belongs to ${other.customer_name}`,
          details: { code, field, existing_customer: { id: other.id, customer_master_code: other.customer_master_code, customer_name: other.customer_name } },
        });
      }
    }

    // originating location
    if (dto.customer_location_id) {
      const [location] = await this.sequelize.query<{ is_active: boolean }>(
        'SELECT is_active FROM mastercreations.location_master WHERE business_id = $1 AND id = $2',
        { bind: [businessId, dto.customer_location_id], type: QueryTypes.SELECT, transaction },
      );

      if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'customer_location_id' } });
      if (!location.is_active) throw bad('Location is inactive', 'INACTIVE_REFERENCE', 'customer_location_id');
    }

    // credit
    const allowCredit = dto.customer_allow_credit ?? current?.customer_allow_credit ?? false;
    const limit = dto.customer_credit_limit !== undefined ? dto.customer_credit_limit : current?.customer_credit_limit;

    if (allowCredit && (dto.customer_allow_credit !== undefined || dto.customer_credit_limit !== undefined) && !(limit && new Decimal(limit).gt(0))) {
      throw bad('Credit customers need a credit limit above zero', 'CREDIT_LIMIT_REQUIRED', 'customer_credit_limit');
    }

    return out;
  }

  /**
   * Credit Account ID: a credit customer gets a ledger under Sundry Debtors (created the first time credit is
   * allowed, kept in step with the customer afterwards). The ledger stays when credit is turned off.
   */
  private async syncCreditLedger(auth: BusinessAuthUser, customer: CustomerMasterModel, transaction: Transaction): Promise<void> {
    if (!customer.customer_allow_credit && !customer.customer_account_id) return;

    const gstin = customer.customer_gstin && parseGstinOrUin(customer.customer_gstin)?.kind === 'gstin' ? customer.customer_gstin : null;
    const gstinOwner = gstin ? await this.accounts.findIdByGstin(auth.businessId, gstin, transaction) : null;
    const ledger = {
      acc_name: `${customer.customer_name} (Customer #${customer.customer_master_code})`,
      acc_bill_wise: true,
      acc_cred_period: customer.customer_credit_days ?? 0,
      acc_cred_limit: customer.customer_credit_limit ?? undefined,
      acc_add1: customer.customer_add1 ?? undefined,
      acc_add2: customer.customer_add2 ?? undefined,
      acc_city: customer.customer_city ?? undefined,
      acc_pincode: customer.customer_pincode ?? undefined,
      acc_state_code: customer.customer_state_code ?? undefined,
      acc_mob: customer.customer_phone ?? undefined,
      acc_email: customer.customer_email ?? undefined,
      // GSTINs are unique across ledgers: skip it when another account (e.g. the same party as a supplier) holds it.
      ...(gstin && (!gstinOwner || gstinOwner === customer.customer_account_id) && { acc_gstin: gstin }),
    };

    if (customer.customer_account_id) {
      await this.accounts.update(auth, customer.customer_account_id, ledger, transaction);

      return;
    }

    const account = await this.accounts.createInTransaction(
      auth,
      { ...ledger, accounts_group_id: await this.accounts.groupIdByKey(auth.businessId, CUSTOMER_GROUP_KEY, transaction) },
      transaction,
    );

    await customer.update({ customer_account_id: account.id }, { transaction });
  }
}
