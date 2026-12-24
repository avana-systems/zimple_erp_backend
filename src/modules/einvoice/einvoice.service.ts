import { BadGatewayException, BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { decrypt, encrypt } from '../../common/utils/crypto.util';
import { AuthConfig } from '../../config/auth.config';
import { EinvoiceConfig } from '../../config/einvoice.config';
import { buildEinvoicePayload, DocumentSource, LineSource } from './einvoice-payload.builder';
import { CancelIrnDto, EinvoiceCredentialsDto, EinvoiceLogQueryDto, EinvoicePendingQueryDto } from './einvoice.dto';
import {
  EINVOICE_PROVIDER,
  EinvoiceCredentials,
  EinvoiceDocType,
  EinvoiceIssue,
  EinvoicePayload,
  EinvoiceProvider,
  IRN_CANCEL_REASONS,
  IrnResult,
  IrpError,
} from './einvoice.interface';

type Row = Record<string, unknown>;

const DOCS: Record<EinvoiceDocType, { table: string; numCol: string; label: string; irpType: 'INV' | 'CRN' }> = {
  sales_register: { table: 'salesmgmt.sales_register', numCol: 'bill_num', label: 'Sales invoice', irpType: 'INV' },
  sales_return: { table: 'salesmgmt.sales_return_register', numCol: 'return_bill_num', label: 'Credit note (sales return)', irpType: 'CRN' },
};
/** The IRP allows cancelling an IRN only within 24 hours of generation; afterwards issue a credit note. */
const CANCEL_WINDOW_MS = 24 * 3600_000;
const ddmmyyyy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
/** IRP times are IST "yyyy-MM-dd HH:mm:ss". */
const istToDate = (v: string | null | undefined) => (v ? new Date(`${v.replace(' ', 'T')}+05:30`) : null);

interface LoadedDoc {
  type: EinvoiceDocType;
  row: Row;
  source: DocumentSource;
  gstRegistrationId: string | null;
  einvoiceEnabled: boolean;
  credentials: EinvoiceCredentials | null;
}

/**
 * GST e-invoicing (IRN) for B2B sales bills and their credit notes (sales returns): builds the NIC JSON from the saved
 * document, validates it, registers it at the IRP, stores IRN / ack / signed QR on the document, cancels within 24 hours,
 * and keeps every IRP call in salesmgmt.einvoice_log. Documents are marked 'pending' when they are saved at a GSTIN with
 * e-invoicing on and a buyer GSTIN; the scheduler (EINVOICE_AUTO_GENERATE) or the user then generates them.
 */
@Injectable()
export class EinvoiceService {
  private readonly logger = new Logger(EinvoiceService.name);
  private readonly cfg: EinvoiceConfig;
  private readonly key: Buffer;

  constructor(
    @Inject(EINVOICE_PROVIDER) private readonly provider: EinvoiceProvider,
    private readonly sequelize: Sequelize,
    config: ConfigService,
  ) {
    this.cfg = config.getOrThrow<EinvoiceConfig>('einvoice');
    this.key = config.getOrThrow<AuthConfig>('auth').encryptionKey;
  }

  // ---------------------------------------------------------------- reads

  /** The e-invoice JSON that would be sent, what the IRP would reject, and whether the document needs an IRN at all. */
  async preview(businessId: string, type: EinvoiceDocType, id: string) {
    const doc = await this.load(businessId, type, id);
    const { payload, issues } = buildEinvoicePayload(doc.source);

    return {
      doc_type: type,
      doc_no: doc.source.doc_no,
      einvoice_status: doc.row.einvoice_status,
      applicable: this.applicable(doc),
      provider: this.provider.name,
      credentials_configured: !!doc.credentials,
      ready: issues.every((i) => i.severity !== 'error') && this.applicable(doc) && (!!doc.credentials || this.provider.name === 'dry_run'),
      issues: [...this.setupIssues(doc), ...issues],
      irn: doc.row.irn ?? null,
      payload,
    };
  }

  /** Bills and credit notes waiting for an IRN (pending / failed), with the last IRP error. */
  pending(businessId: string, q: EinvoicePendingQueryDto) {
    const bind: unknown[] = [businessId, q.location_master_id ?? null, q.from ?? null, q.to ?? null, q.status ?? null];

    return this.sequelize.query(
      `SELECT x.*, lg.error_code AS last_error_code, lg.error_message AS last_error, lg.created_at AS last_attempt_at, COALESCE(n.attempts, 0) AS attempts
         FROM (
           SELECT 'sales_register' AS doc_type, b.id, b.bill_num AS doc_no, b.business_date AS doc_date, b.location_master_id, b.customer_name, b.customer_gstin,
                  b.total_amount, b.einvoice_status, b.irn
             FROM salesmgmt.sales_register b
            WHERE b.business_id = $1 AND b.status = 'posted' AND b.einvoice_status IN ('pending', 'failed')
           UNION ALL
           SELECT 'sales_return', r.id, r.return_bill_num, r.business_date, r.location_master_id, cm.customer_name, COALESCE(b.customer_gstin, cm.customer_gstin),
                  r.total_amount, r.einvoice_status, r.irn
             FROM salesmgmt.sales_return_register r
             LEFT JOIN salesmgmt.sales_register b ON b.business_id = r.business_id AND b.id = r.sales_register_id
             LEFT JOIN customermgmt.customer_master cm ON cm.business_id = r.business_id AND cm.id = r.customer_master_id
            WHERE r.business_id = $1 AND r.status = 'posted' AND r.einvoice_status IN ('pending', 'failed')
         ) x
         LEFT JOIN LATERAL (
           SELECT l.error_code, l.error_message, l.created_at FROM salesmgmt.einvoice_log l
            WHERE l.business_id = $1 AND l.source_doc_type = x.doc_type AND l.source_doc_id = x.id AND l.action = 'generate' ORDER BY l.created_at DESC LIMIT 1
         ) lg ON true
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS attempts FROM salesmgmt.einvoice_log l
            WHERE l.business_id = $1 AND l.source_doc_type = x.doc_type AND l.source_doc_id = x.id AND l.action = 'generate'
         ) n ON true
        WHERE ($2::uuid IS NULL OR x.location_master_id = $2) AND ($3::date IS NULL OR x.doc_date >= $3) AND ($4::date IS NULL OR x.doc_date <= $4)
          AND ($5::text IS NULL OR x.einvoice_status = $5)
        ORDER BY x.doc_date, x.doc_no
        LIMIT 500`,
      { bind, type: QueryTypes.SELECT },
    );
  }

  /** IRP calls, newest first (for one document with doc_type + doc_id). */
  logs(businessId: string, q: EinvoiceLogQueryDto) {
    return this.sequelize.query(
      `SELECT id, gstin, source_doc_type, source_doc_id, doc_no, action, provider, status, irn, error_code, error_message, duration_ms, created_at, created_by,
              ${q.include_payload ? 'request_payload, response' : 'NULL AS request_payload, NULL AS response'}
         FROM salesmgmt.einvoice_log
        WHERE business_id = $1 AND ($2::text IS NULL OR source_doc_type = $2) AND ($3::uuid IS NULL OR source_doc_id = $3)
        ORDER BY created_at DESC LIMIT $4`,
      { bind: [businessId, q.doc_type ?? null, q.doc_id ?? null, q.limit ?? 50], type: QueryTypes.SELECT },
    );
  }

  // ---------------------------------------------------------------- writes

  /** Registers the document at the IRP and stores IRN, ack no / date and signed QR (an IRN the IRP already has is fetched). */
  async generate(auth: { businessId: string; actorId: string | null }, type: EinvoiceDocType, id: string) {
    const doc = await this.load(auth.businessId, type, id);

    if (doc.row.status !== 'posted') throw new ConflictException({ message: `${DOCS[type].label} is cancelled`, details: { code: 'INVALID_DOCUMENT_STATUS' } });
    if (doc.row.einvoice_status === 'generated') return this.result(doc.row, 'already_generated');
    if (doc.row.einvoice_status === 'cancelled') {
      throw new ConflictException({ message: 'The IRN of this document was cancelled; the IRP does not allow a new IRN for the same number', details: { code: 'IRN_CANCELLED' } });
    }
    if (!this.applicable(doc)) {
      throw new ConflictException({
        message: 'E-invoice does not apply: it needs a GSTIN with e-invoicing on and a buyer GSTIN (B2B)',
        details: { code: 'EINVOICE_NOT_APPLICABLE' },
      });
    }

    const { payload, issues } = buildEinvoicePayload(doc.source);
    const blocking = [...this.setupIssues(doc), ...issues].filter((i) => i.severity === 'error');

    if (blocking.length) {
      await this.markFailed(auth.businessId, type, id);
      await this.log(auth, doc, 'generate', 'failed', { payload, error_code: 'VALIDATION', error_message: blocking.map((i) => i.message).join('; ').slice(0, 2000) });
      throw new UnprocessableEntityException({ message: 'The e-invoice cannot be generated yet', details: { code: 'EINVOICE_INVALID', issues: blocking } });
    }

    const creds = doc.credentials ?? { gstin: doc.source.seller.gstin!, username: '', password: '' };
    const started = Date.now();
    let res: IrnResult;

    try {
      res = await this.provider.generate(creds, payload);
    } catch (err) {
      if (err instanceof IrpError && err.codes.includes('2150')) {
        // Duplicate IRN: the IRP already registered this document (e.g. an earlier attempt timed out after success).
        try {
          res = await this.provider.byDocument(creds, DOCS[type].irpType, doc.source.doc_no, ddmmyyyy(doc.source.doc_date));
        } catch (lookupError) {
          if (!err.existing?.Irn) {
            await this.markFailed(auth.businessId, type, id);
            await this.log(auth, doc, 'fetch', 'failed', { error: lookupError, duration: Date.now() - started });
            throw this.gatewayError(lookupError);
          }
          res = { ...err.existing, SignedQRCode: '' };
        }
        await this.log(auth, doc, 'fetch', 'success', { response: res, irn: res.Irn, duration: Date.now() - started });
      } else {
        await this.markFailed(auth.businessId, type, id);
        await this.log(auth, doc, 'generate', 'failed', { payload, error: err, duration: Date.now() - started });
        throw this.gatewayError(err);
      }
    }

    await this.sequelize.query(
      `UPDATE ${DOCS[type].table}
          SET einvoice_status = 'generated', irn = $3, irn_ack_no = $4, irn_ack_date = $5, signed_qr_code = $6,
              ${type === 'sales_register' ? 'eway_bill_no = COALESCE($7, eway_bill_no), eway_bill_date = COALESCE($8, eway_bill_date),' : ''} updated_at = now()
        WHERE business_id = $1 AND id = $2`,
      {
        bind: [auth.businessId, id, res.Irn, String(res.AckNo), istToDate(res.AckDt), res.SignedQRCode || null, ...(type === 'sales_register' ? [res.EwbNo ? String(res.EwbNo) : null, istToDate(res.EwbDt)] : [])],
      },
    );
    await this.log(auth, doc, 'generate', this.provider.name === 'dry_run' ? 'dry_run' : 'success', { payload, response: res, irn: res.Irn, duration: Date.now() - started });

    return this.result({ ...doc.row, einvoice_status: 'generated', irn: res.Irn, irn_ack_no: res.AckNo, irn_ack_date: istToDate(res.AckDt), signed_qr_code: res.SignedQRCode }, 'generated');
  }

  /** Cancels the IRN at the IRP (only within 24 hours of generation). The document itself stays; void the bill / return next. */
  async cancel(auth: BusinessAuthUser, type: EinvoiceDocType, id: string, dto: CancelIrnDto) {
    const doc = await this.load(auth.businessId, type, id);

    if (doc.row.einvoice_status !== 'generated' || !doc.row.irn) throw new ConflictException({ message: 'The document has no active IRN', details: { code: 'NO_ACTIVE_IRN' } });

    const ack = doc.row.irn_ack_date ? new Date(doc.row.irn_ack_date as string) : null;

    if (ack && Date.now() - ack.getTime() > CANCEL_WINDOW_MS) {
      throw new ConflictException({
        message: 'The IRN is older than 24 hours and can no longer be cancelled; issue a credit note (sales return) instead',
        details: { code: 'IRN_CANCEL_WINDOW_PASSED', irn_ack_date: ack.toISOString() },
      });
    }

    const creds = doc.credentials ?? { gstin: doc.source.seller.gstin!, username: '', password: '' };
    const started = Date.now();

    try {
      const res = await this.provider.cancel(creds, doc.row.irn as string, IRN_CANCEL_REASONS[dto.reason], dto.remark);

      await this.sequelize.query(
        `UPDATE ${DOCS[type].table} SET einvoice_status = 'cancelled', irn_cancelled_at = $3, irn_cancel_reason = $4, updated_at = now() WHERE business_id = $1 AND id = $2`,
        { bind: [auth.businessId, id, istToDate(res.CancelDate) ?? new Date(), `${dto.reason}: ${dto.remark}`] },
      );
      await this.log(auth, doc, 'cancel', this.provider.name === 'dry_run' ? 'dry_run' : 'success', {
        payload: { Irn: doc.row.irn, CnlRsn: IRN_CANCEL_REASONS[dto.reason], CnlRem: dto.remark },
        response: res,
        irn: doc.row.irn as string,
        duration: Date.now() - started,
      });

      return { doc_type: type, id, irn: doc.row.irn, einvoice_status: 'cancelled', cancelled_at: res.CancelDate };
    } catch (err) {
      await this.log(auth, doc, 'cancel', 'failed', { payload: { Irn: doc.row.irn }, error: err, irn: doc.row.irn as string, duration: Date.now() - started });
      throw this.gatewayError(err);
    }
  }

  /** Saves the GSTIN's e-invoice portal API user (password encrypted). */
  async setCredentials(auth: BusinessAuthUser, gstRegistrationId: string, dto: EinvoiceCredentialsDto) {
    const [row] = await this.sequelize.query<{ id: string; gstin: string }>(
      `UPDATE mastercreations.gst_registration SET einvoice_username = $3, einvoice_password_enc = $4, updated_at = now()
        WHERE business_id = $1 AND id = $2 RETURNING id, gstin`,
      { bind: [auth.businessId, gstRegistrationId, dto.username.trim(), encrypt(dto.password, this.key)], type: QueryTypes.SELECT },
    );

    if (!row) throw new NotFoundException({ message: 'GST registration not found', details: { code: 'GST_REGISTRATION_NOT_FOUND' } });

    return { gst_registration_id: row.id, gstin: row.gstin, einvoice_username: dto.username.trim(), credentials_configured: true };
  }

  /** "Test connection": logs in at the IRP with the saved credentials. */
  async testCredentials(auth: BusinessAuthUser, gstRegistrationId: string) {
    const [g] = await this.sequelize.query<{ gstin: string; einvoice_username: string | null; einvoice_password_enc: Buffer | null }>(
      'SELECT gstin, einvoice_username, einvoice_password_enc FROM mastercreations.gst_registration WHERE business_id = $1 AND id = $2',
      { bind: [auth.businessId, gstRegistrationId], type: QueryTypes.SELECT },
    );

    if (!g) throw new NotFoundException({ message: 'GST registration not found', details: { code: 'GST_REGISTRATION_NOT_FOUND' } });
    if (!g.einvoice_username || !g.einvoice_password_enc) throw new BadRequestException({ message: 'Save the e-invoice portal user first', details: { code: 'EINVOICE_CREDENTIALS_MISSING' } });

    const creds = { gstin: g.gstin, username: g.einvoice_username, password: decrypt(g.einvoice_password_enc, this.key) };
    const started = Date.now();
    const entry = { gstin: g.gstin, docType: null, docId: null, docNo: null };

    try {
      const res = await this.provider.authenticate(creds);

      await this.insertLog(auth, entry, 'auth', this.provider.name === 'dry_run' ? 'dry_run' : 'success', { duration: Date.now() - started });

      return { gstin: g.gstin, provider: this.provider.name, connected: true, session_expires_at: res.expiresAt };
    } catch (err) {
      await this.insertLog(auth, entry, 'auth', 'failed', { error: err, duration: Date.now() - started });
      throw this.gatewayError(err);
    }
  }

  /** Scheduler: generates IRNs for pending documents, and retries failed ones whose last error was transient (network / IRP 5xx). */
  async processPending(limit = this.cfg.batchSize): Promise<{ attempted: number; generated: number; failed: number }> {
    const docs = await this.sequelize.query<{ business_id: string; doc_type: EinvoiceDocType; id: string }>(
      `SELECT * FROM (
         SELECT b.business_id, 'sales_register' AS doc_type, b.id, b.einvoice_status, b.sale_date_time AS at FROM salesmgmt.sales_register b
          WHERE b.status = 'posted' AND b.einvoice_status IN ('pending', 'failed')
         UNION ALL
         SELECT r.business_id, 'sales_return', r.id, r.einvoice_status, r.sale_return_date_time FROM salesmgmt.sales_return_register r
          WHERE r.status = 'posted' AND r.einvoice_status IN ('pending', 'failed')
       ) x
       WHERE x.einvoice_status = 'pending' OR EXISTS (
         SELECT 1 FROM (SELECT l.error_code FROM salesmgmt.einvoice_log l
                         WHERE l.business_id = x.business_id AND l.source_doc_id = x.id AND l.action = 'generate' ORDER BY l.created_at DESC LIMIT 1) last
          WHERE last.error_code ~ '^(NETWORK|HTTP_5[0-9][0-9])$')
       ORDER BY x.at LIMIT $1`,
      { bind: [limit], type: QueryTypes.SELECT },
    );
    let generated = 0;

    for (const d of docs) {
      try {
        await this.generate({ businessId: d.business_id, actorId: null }, d.doc_type, d.id);
        generated += 1;
      } catch (err) {
        this.logger.warn(`IRN for ${d.doc_type} ${d.id} failed: ${(err as Error).message}`);
      }
    }

    return { attempted: docs.length, generated, failed: docs.length - generated };
  }

  // ---------------------------------------------------------------- internals

  private applicable(doc: LoadedDoc) {
    return doc.einvoiceEnabled && !!doc.source.buyer.gstin;
  }

  private setupIssues(doc: LoadedDoc): EinvoiceIssue[] {
    const issues: EinvoiceIssue[] = [];

    if (!doc.gstRegistrationId) issues.push({ severity: 'error', code: 'NO_GST_REGISTRATION', field: 'SellerDtls.Gstin', message: 'The location has no GST registration' });
    if (!doc.credentials && this.provider.name !== 'dry_run') {
      issues.push({ severity: 'error', code: 'EINVOICE_CREDENTIALS_MISSING', field: 'credentials', message: 'Save the e-invoice portal user for this GSTIN first' });
    }

    return issues;
  }

  private async load(businessId: string, type: EinvoiceDocType, id: string): Promise<LoadedDoc> {
    const party = `l.address AS seller_address, l.city AS seller_city, l.pin AS seller_pin, l.state_code AS seller_state, l.phone AS seller_phone, l.email AS seller_email,
                   g.id AS gst_registration_id, g.gstin AS seller_gstin, g.einvoice_enabled, g.einvoice_username, g.einvoice_password_enc,
                   le.legal_name AS seller_legal_name, le.trade_name AS seller_trade_name,
                   cm.customer_name, cm.customer_gstin_legal_name, cm.customer_add1, cm.customer_add2, cm.customer_city, cm.customer_pincode,
                   cm.customer_state_code AS buyer_state_master, cm.customer_phone AS buyer_phone, cm.customer_email AS buyer_email, cm.customer_gstin AS buyer_gstin_master`;
    const joins = `JOIN mastercreations.location_master l ON l.business_id = h.business_id AND l.id = h.location_master_id
                   JOIN mastercreations.legal_entity_master le ON le.business_id = l.business_id AND le.id = l.legal_entity_master_id
                   LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
                   LEFT JOIN customermgmt.customer_master cm ON cm.business_id = h.business_id AND cm.id = h.customer_master_id`;
    const [row] =
      type === 'sales_register'
        ? await this.sequelize.query<Row>(`SELECT h.*, h.customer_gstin AS buyer_gstin, h.customer_state_code AS buyer_state, ${party} FROM salesmgmt.sales_register h ${joins} WHERE h.business_id = $1 AND h.id = $2`, {
            bind: [businessId, id],
            type: QueryTypes.SELECT,
          })
        : await this.sequelize.query<Row>(
            `SELECT h.*, b.bill_num AS original_no, b.business_date AS original_date, b.customer_gstin AS buyer_gstin, b.customer_state_code AS buyer_state,
                    COALESCE(b.price_includes_tax, s.price_includes_tax) AS price_includes_tax, 0 AS other_charges, ${party}
               FROM salesmgmt.sales_return_register h
               LEFT JOIN salesmgmt.sales_register b ON b.business_id = h.business_id AND b.id = h.sales_register_id
               LEFT JOIN salesmgmt.sales_setting s ON s.business_id = h.business_id
               ${joins} WHERE h.business_id = $1 AND h.id = $2`,
            { bind: [businessId, id], type: QueryTypes.SELECT },
          );

    if (!row) throw new NotFoundException({ message: `${DOCS[type].label} not found`, details: { code: 'DOCUMENT_NOT_FOUND' } });

    const detailTable = type === 'sales_register' ? 'sales_register_details' : 'sales_return_register_details';
    const fk = type === 'sales_register' ? 'sales_register_id' : 'sales_return_register_id';
    const lines = await this.sequelize.query<LineSource>(
      `SELECT d.line_no, im.item_name, hs.item_hsn AS hsn, u.item_unit_uqc_code AS uqc, COALESCE(d.item_barcode, d.item_child_barcode) AS barcode,
              c.batch_no, c.expiry_date::text AS expiry_date, d.item_qty::text, d.item_sale_rate::text, d.item_gst_rate::text, COALESCE(d.cess_rate, 0)::text AS cess_rate,
              d.taxable_value::text, d.cgst_amount::text, d.sgst_amount::text, d.igst_amount::text, d.cess_amount::text, d.item_row_total::text
         FROM salesmgmt.${detailTable} d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
         LEFT JOIN inventorymgmt.item_hsn hs ON hs.business_id = im.business_id AND hs.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN inventorymgmt.item_child_barcode c ON c.business_id = d.business_id AND c.id = d.item_child_barcode_id
        WHERE d.business_id = $1 AND d.${fk} = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );
    const buyerGstin = (row.buyer_gstin ?? row.buyer_gstin_master ?? null) as string | null;
    const dateOf = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
    const source: DocumentSource = {
      doc_type: DOCS[type].irpType,
      doc_no: row[DOCS[type].numCol] as string,
      doc_date: dateOf(row.business_date),
      price_includes_tax: !!row.price_includes_tax,
      is_inter_state: !!row.is_inter_state,
      place_of_supply: (row.place_of_supply as string | null) ?? null,
      seller: {
        gstin: (row.seller_gstin as string | null) ?? null,
        legal_name: row.seller_legal_name as string,
        trade_name: row.seller_trade_name as string | null,
        address1: row.seller_address as string | null,
        city: row.seller_city as string | null,
        pin: row.seller_pin as string | null,
        state_code: row.seller_state as string | null,
        phone: row.seller_phone as string | null,
        email: row.seller_email as string | null,
      },
      buyer: {
        gstin: buyerGstin,
        legal_name: (row.customer_gstin_legal_name ?? row.customer_name ?? null) as string | null,
        trade_name: row.customer_gstin_legal_name && row.customer_name !== row.customer_gstin_legal_name ? (row.customer_name as string) : null,
        address1: (row.customer_add1 ?? row.billing_address ?? null) as string | null,
        address2: row.customer_add2 as string | null,
        city: row.customer_city as string | null,
        pin: row.customer_pincode as string | null,
        state_code: (row.buyer_state ?? row.buyer_state_master ?? buyerGstin?.slice(0, 2) ?? null) as string | null,
        phone: row.buyer_phone as string | null,
        email: row.buyer_email as string | null,
      },
      lines,
      other_charges: String(row.other_charges ?? 0),
      round_off: String(row.round_off ?? 0),
      total_amount: String(row.total_amount),
      original: type === 'sales_return' && row.original_no ? { doc_no: row.original_no as string, doc_date: dateOf(row.original_date) } : null,
      // Internal comments are not sent: InvRm is printed on the e-invoice.
      remarks: null,
    };
    const credentials =
      row.einvoice_username && row.einvoice_password_enc
        ? { gstin: row.seller_gstin as string, username: row.einvoice_username as string, password: decrypt(row.einvoice_password_enc as Buffer, this.key) }
        : null;

    return { type, row, source, gstRegistrationId: (row.gst_registration_id as string | null) ?? null, einvoiceEnabled: !!row.einvoice_enabled, credentials };
  }

  private result(row: Row, outcome: 'generated' | 'already_generated') {
    return {
      outcome,
      provider: this.provider.name,
      einvoice_status: row.einvoice_status,
      irn: row.irn,
      irn_ack_no: row.irn_ack_no,
      irn_ack_date: row.irn_ack_date,
      signed_qr_code: row.signed_qr_code,
      eway_bill_no: row.eway_bill_no ?? null,
    };
  }

  private markFailed(businessId: string, type: EinvoiceDocType, id: string) {
    return this.sequelize.query(`UPDATE ${DOCS[type].table} SET einvoice_status = 'failed', updated_at = now() WHERE business_id = $1 AND id = $2 AND einvoice_status <> 'generated'`, {
      bind: [businessId, id],
    });
  }

  private gatewayError(err: unknown) {
    if (err instanceof IrpError) {
      return new BadGatewayException({ message: `IRP: ${err.message}`, details: { code: 'IRP_ERROR', irp_codes: err.codes } });
    }

    return new BadGatewayException({ message: `IRP call failed: ${(err as Error).message}`, details: { code: 'IRP_ERROR' } });
  }

  private log(
    auth: { businessId: string; actorId: string | null },
    doc: LoadedDoc,
    action: 'generate' | 'cancel' | 'fetch',
    status: 'success' | 'failed' | 'dry_run',
    o: { payload?: EinvoicePayload | Row; response?: unknown; error?: unknown; error_code?: string; error_message?: string; irn?: string; duration?: number },
  ) {
    return this.insertLog(auth, { gstin: doc.source.seller.gstin, docType: doc.type, docId: doc.row.id as string, docNo: doc.source.doc_no }, action, status, o);
  }

  private async insertLog(
    auth: { businessId: string; actorId: string | null },
    e: { gstin: string | null; docType: EinvoiceDocType | null; docId: string | null; docNo: string | null },
    action: 'generate' | 'cancel' | 'fetch' | 'auth',
    status: 'success' | 'failed' | 'dry_run',
    o: { payload?: unknown; response?: unknown; error?: unknown; error_code?: string; error_message?: string; irn?: string; duration?: number },
  ) {
    const err = o.error as IrpError | Error | undefined;
    const code = o.error_code ?? (err instanceof IrpError ? err.codes.join(',') || 'IRP' : err ? 'ERROR' : null);
    const message = o.error_message ?? (err ? err.message.slice(0, 2000) : null);

    try {
      await this.sequelize.query(
        `INSERT INTO salesmgmt.einvoice_log (business_id, gstin, source_doc_type, source_doc_id, doc_no, action, provider, status, irn, request_payload, response, error_code, error_message, duration_ms, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13, $14, $15)`,
        {
          bind: [
            auth.businessId, e.gstin, e.docType, e.docId, e.docNo, action, this.provider.name, status, o.irn ?? null,
            o.payload ? JSON.stringify(o.payload) : null,
            o.response !== undefined ? JSON.stringify(o.response) : err instanceof IrpError && err.response ? JSON.stringify(err.response) : null,
            code, message, o.duration ?? null, auth.actorId,
          ],
        },
      );
    } catch (logError) {
      this.logger.error(`einvoice_log insert failed: ${(logError as Error).message}`);
    }
  }
}

