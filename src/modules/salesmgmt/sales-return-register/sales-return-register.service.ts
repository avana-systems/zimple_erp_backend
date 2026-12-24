import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo, peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { placeOfSupplyLabel } from '../../../common/utils/gst.util';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { CustomerLoyaltyService } from '../../customermgmt/customer-loyalty/customer-loyalty.service';
import { StockPostingService } from '../../inventorymgmt/stock-register/stock-posting.service';
import { StockMovementInput, StockWarning } from '../../inventorymgmt/stock-register/stock-register.interface';
import { CreditNoteService } from '../credit-note/credit-note.service';
import { CustomerRow, SalesContextService } from '../sales-document/sales-context.service';
import { taxSummary } from '../sales-document/sales-document.service';
import { computeSalesLine, computeSalesTotals, SalesTaxResult } from '../sales-document/sales-tax.util';
import { SalesRegisterService } from '../sales-register/sales-register.service';
import { CreateSalesReturnDto, REFUND_METHODS, ReturnContextQueryDto, ReturnInvoiceLookupQueryDto, SalesReturnQueryDto } from './sales-return-register.dto';

type Row = Record<string, unknown>;

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
import { SalesReturnRegisterDetailsModel, SalesReturnRegisterModel, SalesReturnRegisterMopModel } from './sales-return-register.model';
import { inRolledBackTransaction } from '../../../common/utils/transaction.util';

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
    private readonly bills: SalesRegisterService,
    private readonly sequelize: Sequelize,
  ) {}

  /** The customer's posted bills with a balance due, oldest first (Khata adjustment order), leaving out `exceptBillId`. */
  private openBills(businessId: string, customerId: string, exceptBillId: string | null, transaction: Transaction) {
    return this.sequelize.query<{ id: string; bill_num: string; business_date: string; balance_due: string }>(
      `SELECT id, bill_num, business_date, balance_due FROM salesmgmt.sales_register
        WHERE business_id = $1 AND customer_master_id = $2 AND status = 'posted' AND balance_due > 0 AND ($3::uuid IS NULL OR id <> $3)
        ORDER BY sale_date_time, sales_register_code`,
      { bind: [businessId, customerId, exceptBillId], type: QueryTypes.SELECT, transaction },
    );
  }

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
      .add(
        '(r.return_bill_num ILIKE ? OR r.bill_num ILIKE ? OR cn.credit_note_no ILIKE ? OR c.customer_name ILIKE ? OR c.customer_phone ILIKE ? OR c.customer_gstin ILIKE ?)',
        q.search ? `%${q.search.trim()}%` : undefined,
      );

    return sqlPage(
      this.sequelize,
      `SELECT r.id, r.return_bill_num, r.bill_num, r.business_date, r.sale_return_date_time, r.location_master_id, r.customer_master_id, c.customer_name,
              c.customer_gstin, t.sales_return_type_name, r.taxable_amount, (r.cgst_amount + r.sgst_amount + r.igst_amount + r.cess_amount) AS gst_reversal,
              r.total_amount, r.refund_method, r.refunded_amount, r.credit_note_id, cn.credit_note_no, cn.balance AS credit_note_balance, cn.valid_until AS credit_note_valid_until,
              r.status
         FROM salesmgmt.sales_return_register r
         JOIN salesmgmt.sales_return_type t ON t.business_id = r.business_id AND t.id = r.sales_return_type_id
         LEFT JOIN customermgmt.customer_master c ON c.business_id = r.business_id AND c.id = r.customer_master_id
         LEFT JOIN salesmgmt.credit_note cn ON cn.business_id = r.business_id AND cn.id = r.credit_note_id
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
              COALESCE(p.mop_name, CASE WHEN r.refund_method = 'khata' THEN 'Khata adjustment' ELSE 'Credit note' END) AS refunded_via, COALESCE(m.mop_id_amount, cn.amount) AS amount,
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

  /** A return with lines (HSN, batch, unit), refunds, reason, customer, its credit note and the bills it was adjusted against (Khata). */
  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const [lines, refunds, [extra], adjustments] = await Promise.all([
      this.sequelize.query<Row>(
        `SELECT d.*, im.item_name, im.item_print_name, h.item_hsn, u.item_unit_name, c.batch_no, c.expiry_date
           FROM salesmgmt.sales_return_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
           LEFT JOIN inventorymgmt.item_child_barcode c ON c.business_id = d.business_id AND c.id = d.item_child_barcode_id
          WHERE d.business_id = $1 AND d.sales_return_register_id = $2 ORDER BY d.line_no`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.mops.findAll({ where: { business_id: businessId, sales_return_register_id: id } }),
      this.sequelize.query<Row>(
        `SELECT t.sales_return_type_name, cm.customer_name, cm.customer_phone, cm.customer_gstin, b.business_date AS bill_date,
                cn.credit_note_no, cn.credit_note_date, cn.valid_until AS credit_note_valid_until, cn.amount AS credit_note_amount,
                cn.balance AS credit_note_balance, cn.status AS credit_note_status
           FROM salesmgmt.sales_return_register r
           JOIN salesmgmt.sales_return_type t ON t.business_id = r.business_id AND t.id = r.sales_return_type_id
           LEFT JOIN customermgmt.customer_master cm ON cm.business_id = r.business_id AND cm.id = r.customer_master_id
           LEFT JOIN salesmgmt.sales_register b ON b.business_id = r.business_id AND b.id = r.sales_register_id
           LEFT JOIN salesmgmt.credit_note cn ON cn.business_id = r.business_id AND cn.id = r.credit_note_id
          WHERE r.business_id = $1 AND r.id = $2`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      header.credit_note_id
        ? this.sequelize.query<Row>(
            `SELECT m.sales_register_id, b.bill_num, b.business_date AS bill_date, m.mop_id_amount AS amount
               FROM salesmgmt.sales_register_mop m JOIN salesmgmt.sales_register b ON b.business_id = m.business_id AND b.id = m.sales_register_id
              WHERE m.business_id = $1 AND m.credit_note_id = $2 ORDER BY b.business_date, b.bill_num`,
            { bind: [businessId, header.credit_note_id], type: QueryTypes.SELECT },
          )
        : Promise.resolve([] as Row[]),
    ]);

    return {
      ...header.toJSON(),
      ...extra,
      place_of_supply_label: placeOfSupplyLabel(header.place_of_supply),
      gross_return_value: header.taxable_amount,
      gst_reversal: money(D(header.cgst_amount).plus(header.sgst_amount).plus(header.igst_amount).plus(header.cess_amount)),
      lines,
      tax_summary: taxSummary(lines),
      refunds,
      khata_adjustments: adjustments,
    };
  }

  /** "Return Details" header: the numbers the return and its credit note will get, date, reasons, settlement options, credit note validity. */
  async entryContext(businessId: string, q: ReturnContextQueryDto) {
    const settings = await this.sales.settings(businessId);
    const location = await this.context.location(businessId, q.location_master_id);
    const date = q.business_date ?? todayIst();
    const year = await this.context.yearFor(businessId, location.legal_entity_master_id, date);
    const [reasons, bankModes, note] = await Promise.all([
      this.sequelize.query(
        'SELECT id, sales_return_type_code, sales_return_type_name, restock_default FROM salesmgmt.sales_return_type WHERE business_id = $1 AND is_active ORDER BY sales_return_type_name',
        { bind: [businessId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query(
        `SELECT id, mop_name, mop_type FROM accounts.mode_of_payment WHERE business_id = $1 AND is_active AND mop_type NOT IN ('cash', 'credit', 'credit_note', 'loyalty_points') ORDER BY mop_code`,
        { bind: [businessId], type: QueryTypes.SELECT },
      ),
      this.creditNotes.peekNext(businessId, date),
    ]);

    return {
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code, place_of_supply_label: placeOfSupplyLabel(location.state_code) },
      financial_year: year.fy_label,
      return_no_preview: await peekDocNo(this.sequelize, 'salesmgmt.sales_return_register', businessId, year.id, settings.return_number_prefix, salesDocYear(year.fy_label)),
      business_date: date,
      return_reasons: reasons,
      refund_methods: REFUND_METHODS,
      bank_payment_modes: bankModes,
      credit_note: note,
      require_open_shift: settings.require_open_shift,
    };
  }

  /**
   * "Fetch Invoice": the bill with customer, GSTIN, place of supply and each line's HSN, batch, sold / returned / returnable qty.
   * Also the GST time limit for a credit note (s.34(2) CGST Act: by 30 November after the end of the bill's financial year).
   */
  async invoiceLookup(businessId: string, q: ReturnInvoiceLookupQueryDto) {
    if (!q.bill_num && !q.sales_register_id) throw new BadRequestException({ message: 'Send bill_num or sales_register_id', details: { code: 'BILL_REQUIRED' } });

    const [bill] = await this.sequelize.query<Row>(
      `SELECT b.id, b.bill_num, b.business_date, b.sale_date_time, b.location_master_id, b.customer_master_id, b.customer_name, b.customer_phone, b.customer_gstin,
              b.place_of_supply, b.is_inter_state, b.price_includes_tax, b.taxable_amount, b.total_amount, b.paid_amount, b.balance_due, b.payment_status,
              b.einvoice_status, b.irn, b.status, cm.customer_whatsapp, cm.customer_email, fy.end_date AS fy_end_date
         FROM salesmgmt.sales_register b
         LEFT JOIN customermgmt.customer_master cm ON cm.business_id = b.business_id AND cm.id = b.customer_master_id
         LEFT JOIN accounts.financial_year fy ON fy.business_id = b.business_id AND fy.id = b.financial_year_id
        WHERE b.business_id = $1 AND ($2::uuid IS NOT NULL AND b.id = $2 OR $2::uuid IS NULL AND upper(b.bill_num) = upper($3))
        ORDER BY b.sale_date_time DESC LIMIT 1`,
      { bind: [businessId, q.sales_register_id ?? null, q.bill_num?.trim() ?? null], type: QueryTypes.SELECT },
    );

    if (!bill) throw new NotFoundException({ message: 'Invoice not found', details: { code: 'SALES_BILL_NOT_FOUND' } });

    const lines = await this.sequelize.query<Row>(
      `SELECT d.id AS sales_register_details_id, d.line_no, d.item_master_id, im.item_name, im.item_print_name, h.item_hsn, u.item_unit_name,
              d.item_child_barcode_id, d.item_child_barcode, c.batch_no, c.expiry_date, d.item_mrp, d.item_sale_rate, d.discount_pct, d.item_gst_rate,
              d.cess_rate, d.item_qty AS sold_qty, d.taxable_value, d.item_row_total, COALESCE(r.returned, 0) AS returned_qty,
              d.item_qty - COALESCE(r.returned, 0) AS returnable_qty
         FROM salesmgmt.sales_register_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN inventorymgmt.item_child_barcode c ON c.business_id = d.business_id AND c.id = d.item_child_barcode_id
         LEFT JOIN LATERAL (
           SELECT sum(x.item_qty) AS returned FROM salesmgmt.sales_return_register_details x
             JOIN salesmgmt.sales_return_register rh ON rh.business_id = x.business_id AND rh.id = x.sales_return_register_id
            WHERE x.business_id = d.business_id AND x.sales_register_details_id = d.id AND rh.status <> 'cancelled'
         ) r ON true
        WHERE d.business_id = $1 AND d.sales_register_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, bill.id], type: QueryTypes.SELECT },
    );
    const returns = await this.sequelize.query(
      `SELECT r.id, r.return_bill_num, r.business_date, r.total_amount, r.refund_method, cn.credit_note_no
         FROM salesmgmt.sales_return_register r LEFT JOIN salesmgmt.credit_note cn ON cn.business_id = r.business_id AND cn.id = r.credit_note_id
        WHERE r.business_id = $1 AND r.sales_register_id = $2 AND r.status <> 'cancelled' ORDER BY r.sale_return_date_time`,
      { bind: [businessId, bill.id], type: QueryTypes.SELECT },
    );
    const deadline = bill.fy_end_date ? `${String(bill.fy_end_date).slice(0, 4)}-11-30` : null;
    const shown = lines.map((l) => ({
      ...l,
      line_status: D(l.returnable_qty as string).lte(0) ? 'returned' : D(l.returned_qty as string).gt(0) ? 'partly_returned' : 'open',
    }));
    const warnings: string[] = [];

    if (bill.status !== 'posted') warnings.push('This invoice is cancelled; it cannot be returned against');
    if (deadline && todayIst() > deadline) warnings.push(`GST credit note time limit (${deadline}) has passed: the return can be taken, but GST on it cannot be reduced in GSTR-1`);
    if (bill.irn) warnings.push('This invoice has an e-invoice IRN: report the credit note on the e-invoice portal too');

    return {
      bill: {
        ...bill,
        is_b2b: !!bill.customer_gstin,
        place_of_supply_label: placeOfSupplyLabel(bill.place_of_supply as string | null),
        supply_type: bill.is_inter_state ? 'inter_state' : 'intra_state',
      },
      verified: bill.status === 'posted',
      lines: shown,
      billed_item_count: shown.length,
      fully_returned: shown.length > 0 && shown.every((l) => l.line_status === 'returned'),
      previous_returns: returns,
      gst_credit_note_deadline: deadline,
      gst_reversal_allowed: !deadline || todayIst() <= deadline,
      warnings,
    };
  }

  /**
   * Live "Return Details" totals (saves nothing): priced lines, gross return value (taxable), GST reversal, round off, net credit,
   * and how it settles — bill credit cleared first, then the refund method (Khata: the open bills it would pay).
   */
  async preview(auth: BusinessAuthUser, dto: CreateSalesReturnDto) {
    return inRolledBackTransaction(this.sequelize, async (t) => {
      const p = await this.priceReturn(auth, dto, t);
      const ids = [...new Set(p.built.map((b) => b.row.item_master_id as string))];
      const facts = await this.sequelize.query<Row>(
        `SELECT im.id, im.item_name, h.item_hsn, u.item_unit_name FROM inventorymgmt.item_master im
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
          WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
        { bind: [auth.businessId, ids], type: QueryTypes.SELECT, transaction: t },
      );
      const factOf = new Map(facts.map((f) => [f.id as string, f]));
      const lines = p.built.map((b) => {
        const { id: _id, ...fact } = factOf.get(b.row.item_master_id as string) ?? {};

        return { ...b.row, ...fact } as Row;
      });
      const refundMethod = p.refund.gt(0) ? dto.refund_method : 'none';

      if (refundMethod === 'khata' && !p.customer) {
        throw new BadRequestException({ message: 'Adjust in Khata needs a customer', details: { code: 'CUSTOMER_REQUIRED', field: 'customer_master_id' } });
      }
      const khata: Row[] = [];

      if (refundMethod === 'khata' && p.customer) {
        let left = p.refund;

        for (const open of await this.openBills(auth.businessId, p.customer.id, p.bill?.id ?? null, t)) {
          if (left.lte(0)) break;

          const amount = Decimal.min(left, open.balance_due);

          khata.push({ sales_register_id: open.id, bill_num: open.bill_num, bill_date: open.business_date, balance_due: open.balance_due, amount: money(amount) });
          left = left.minus(amount);
        }
      }

      const toNote = refundMethod === 'credit_note' || refundMethod === 'khata';
      const adjusted = khata.reduce((acc, k) => acc.plus(k.amount as string), D(0));
      const validity = dto.credit_note_validity_days ?? p.settings.credit_note_validity_days;

      return {
        business_date: p.date,
        customer: p.customer && { id: p.customer.id, customer_name: p.customer.customer_name, customer_gstin: p.customer.customer_gstin, customer_phone: p.customer.customer_phone },
        bill: p.bill && { id: p.bill.id, bill_num: p.bill.bill_num, balance_due: p.bill.balance_due },
        return_reason: p.type.sales_return_type_name,
        is_inter_state: p.interState,
        lines,
        tax_summary: taxSummary(lines),
        totals: {
          gross_return_value: p.totals.taxable_amount,
          cgst_amount: p.totals.cgst_amount,
          sgst_amount: p.totals.sgst_amount,
          igst_amount: p.totals.igst_amount,
          cess_amount: p.totals.cess_amount,
          gst_reversal: money(D(p.totals.cgst_amount).plus(p.totals.sgst_amount).plus(p.totals.igst_amount).plus(p.totals.cess_amount)),
          round_off: p.totals.round_off,
          net_credit_amount: p.totals.total_amount,
        },
        settlement: {
          bill_credit_cleared: money(p.clearCredit),
          refund_method: refundMethod,
          refund_amount: money(p.refund),
          khata_adjustments: khata,
          khata_adjusted: money(adjusted),
          credit_note_amount: toNote ? money(p.refund) : '0.00',
          credit_note_left_for_future_use: toNote ? money(p.refund.minus(adjusted)) : '0.00',
          credit_note_validity_days: toNote ? validity : null,
          credit_note_valid_until: toNote ? addDays(p.date, validity) : null,
        },
      };
    });
  }

  /** "Print Credit Note": GST credit note payload — seller, buyer, original invoice, lines with HSN / batch, GST by rate, settlement. */
  async print(businessId: string, id: string) {
    const ret = await this.getDetail(businessId, id);
    const [seller] = await this.sequelize.query<Row>(
      `SELECT b.business_name, l.location_name, l.address, l.city, l.pin, l.state_code, l.phone, g.gstin
         FROM mastercreations.business_master b
         JOIN mastercreations.location_master l ON l.business_id = b.id AND l.id = $2
         LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE b.id = $1`,
      { bind: [businessId, ret.location_master_id], type: QueryTypes.SELECT },
    );
    const [buyer] = ret.customer_master_id
      ? await this.sequelize.query<Row>(
          `SELECT customer_name, customer_phone, customer_gstin, customer_add1, customer_add2, customer_city, customer_pincode, customer_state_code
             FROM customermgmt.customer_master WHERE business_id = $1 AND id = $2`,
          { bind: [businessId, ret.customer_master_id], type: QueryTypes.SELECT },
        )
      : [null];

    return {
      title: 'Credit Note',
      document_no: ret.return_bill_num,
      document_date: ret.business_date,
      seller,
      buyer,
      original_invoice: ret.sales_register_id ? { bill_num: ret.bill_num, bill_date: (ret as Row).bill_date ?? null } : null,
      place_of_supply: placeOfSupplyLabel(ret.place_of_supply),
      return_reason: (ret as Row).sales_return_type_name,
      return_document: ret,
      tax_summary: ret.tax_summary,
    };
  }

  async create(auth: BusinessAuthUser, dto: CreateSalesReturnDto) {
    const { id, warnings } = await this.sequelize.transaction((t) => this.createInTransaction(auth, dto, t));

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    const warnings = await this.sequelize.transaction(async (transaction) => {
      const ret = await this.header(auth.businessId, id, transaction);

      if (ret.status !== 'posted') throw new ConflictException({ message: 'Return is already cancelled', details: { code: 'INVALID_DOCUMENT_STATUS' } });
      if (ret.einvoice_status === 'generated') {
        throw new ConflictException({
          message: 'This credit note has an active IRN: cancel it at the IRP first (POST /einvoice/sales-returns/:id/cancel, within 24 hours)',
          details: { code: 'IRN_ACTIVE', irn: ret.irn },
        });
      }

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

  /** Prices a return (type, bill lines at their sold price and GST, returnable caps, totals, settlement split) inside the caller's transaction. */
  private async priceReturn(auth: BusinessAuthUser, dto: CreateSalesReturnDto, transaction: Transaction) {
    const settings = await this.sales.settings(auth.businessId, transaction);
    const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
    const date = dto.business_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, transaction);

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

    return { settings, location, date, year, type, bill, billLines, customer, interState, inclusive, built, totals, total, clearCredit, refund };
  }

  private async createInTransaction(auth: BusinessAuthUser, dto: CreateSalesReturnDto, transaction: Transaction) {
    const { settings, location, date, year, type, bill, billLines, customer, interState, built, totals, total, clearCredit, refund } = await this.priceReturn(auth, dto, transaction);

    await this.sales.assertDayOpen(auth.businessId, location.id, date, transaction);

    const shiftId = dto.counter_master_id ? (await this.sales.openShift(auth.businessId, dto.counter_master_id, location.id, transaction)).id : null;

    if (!shiftId && settings.require_open_shift && ['cash', 'original_mop'].includes(dto.refund_method)) {
      throw new BadRequestException({ message: 'counter_master_id is required to pay a refund from the till', details: { code: 'COUNTER_REQUIRED' } });
    }

    if (dto.refund_method === 'khata' && refund.gt(0) && !customer) {
      throw new BadRequestException({ message: 'Adjust in Khata needs a customer', details: { code: 'CUSTOMER_REQUIRED', field: 'customer_master_id' } });
    }

    const code = await nextBusinessCode(this.sequelize, transaction, 'salesmgmt.sales_return_register', 'sales_return_register_code', auth.businessId);
    const returnNo = await nextDocNo(this.sequelize, transaction, 'salesmgmt.sales_return_register', auth.businessId, year.id, settings.return_number_prefix, salesDocYear(year.fy_label));

    // GST credit note e-invoice: needed when the GSTIN e-invoices and the buyer has a GSTIN (B2B).
    const [einv] = await this.sequelize.query<{ einvoice_enabled: boolean | null; bill_gstin: string | null }>(
      `SELECT g.einvoice_enabled, (SELECT b.customer_gstin FROM salesmgmt.sales_register b WHERE b.business_id = l.business_id AND b.id = $3) AS bill_gstin
         FROM mastercreations.location_master l LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
        WHERE l.business_id = $1 AND l.id = $2`,
      { bind: [auth.businessId, location.id, bill?.id ?? null], type: QueryTypes.SELECT, transaction },
    );
    const einvoiceStatus = einv?.einvoice_enabled && (einv.bill_gstin ?? customer?.customer_gstin) ? 'pending' : 'not_applicable';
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
        einvoice_status: einvoiceStatus,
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
      if (dto.refund_method === 'credit_note' || dto.refund_method === 'khata') {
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
            validity_days: dto.credit_note_validity_days,
          },
          transaction,
        );

        await ret.update({ credit_note_id: note.id }, { transaction });

        // Adjust in Khata: the note pays the customer's other open bills, oldest first; what is left stays on the note.
        if (dto.refund_method === 'khata') {
          const creditNoteMop = await this.sales.mopByType(auth.businessId, 'credit_note', transaction);
          let left = D(refund);

          for (const open of await this.openBills(auth.businessId, customer!.id, bill?.id ?? null, transaction)) {
            if (left.lte(0)) break;

            const amount = Decimal.min(left, open.balance_due);

            await this.bills.collectPaymentInTransaction(
              auth,
              open.id,
              { payments: [{ mode_of_payment_id: creditNoteMop.id, amount: money(amount), credit_note_id: note.id, reference_no: returnNo }] },
              transaction,
            );
            left = left.minus(amount);
          }
        }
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
