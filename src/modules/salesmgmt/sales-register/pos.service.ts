import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { EinvoiceConfig } from '../../../config/einvoice.config';
import { peekDocNo, salesDocYear } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, money } from '../../../common/utils/money.util';
import { toE164 } from '../../../common/utils/phone.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { SalesContextService } from '../sales-document/sales-context.service';
import { parseScaleLabel } from '../sales-document/sales-pricing.util';
import { matchesTargets } from '../sales-scheme/sales-scheme.engine';
import { pricingMoment, SalesSchemeService } from '../sales-scheme/sales-scheme.service';
import { PosContextQueryDto, PosCustomerLookupQueryDto, PosScanQueryDto, PosUpiQrQueryDto, QuickPickQueryDto } from './sales-register.dto';

type Row = Record<string, unknown>;

/**
 * Reads behind the POS Counter screen that are not a bill: the header / status bar context, the fast-pick panel,
 * scan resolution with scheme hints, customer lookup by mobile / name, and the UPI QR payload.
 */
@Injectable()
export class PosService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly sales: SalesContextService,
    private readonly posting: PostingContextService,
    private readonly schemes: SalesSchemeService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Everything around the cart in one call: location, FY + quarter ("FY 2024-25 (Q3)"), next bill number (not
   * reserved), GSTIN + e-invoice / e-way flags and GSP status ("GSTN Active / E-Invoice Sync"), counter with its
   * printer and open shift ("POS Counter #02 · Cashier: Anjali Sharma (OP-410)"), held-bill and offline badges,
   * the settings the cart needs, payment modes, fast-pick tabs. Problems come back in blockers, not as errors.
   */
  async context(auth: BusinessAuthUser, q: PosContextQueryDto) {
    const businessId = auth.businessId;
    const location = await this.posting.location(businessId, q.location_master_id);
    const settings = await this.sales.settings(businessId);

    const [header, counters, [badges], mops, groups] = await Promise.all([
      this.screenHeader(auth, location),
      this.sequelize.query<{ id: string; counter_master_code: number; counter_name: string; counter_device_id: string | null; receipt_printer: string | null; shift: Row | null }>(
        `SELECT c.id, c.counter_master_code, c.counter_name, c.counter_device_id, c.receipt_printer,
                (SELECT json_build_object('cashier_shift_id', s.id, 'cashier_shift_code', s.cashier_shift_code, 'business_date', s.business_date, 'opened_at', s.opened_at,
                                          'employee_master_id', s.employee_master_id, 'employee_master_code', e.employee_master_code,
                                          'employee_name', trim(e.first_name || ' ' || coalesce(e.last_name, '')))
                   FROM salesmgmt.cashier_shift s
                   LEFT JOIN mastercreations.employee_master e ON e.business_id = s.business_id AND e.id = s.employee_master_id
                  WHERE s.business_id = c.business_id AND s.counter_master_id = c.id AND s.status = 'open'
                  ORDER BY s.opened_at DESC LIMIT 1) AS shift
           FROM salesmgmt.counter_master c
          WHERE c.business_id = $1 AND c.location_master_id = $2 AND c.is_active AND ($3::uuid IS NULL OR c.id = $3)
          ORDER BY c.counter_master_code`,
        { bind: [businessId, location.id, q.counter_master_id ?? null], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ held_bills: number; flagged_bills: number; einvoice_pending: number }>(
        `SELECT (SELECT count(DISTINCT pending_bill_ref)::int FROM salesmgmt.sales_bill_pending
                  WHERE business_id = $1 AND location_master_id = $2 AND ($3::uuid IS NULL OR counter_master_id = $3)) AS held_bills,
                (SELECT count(*)::int FROM salesmgmt.sales_register WHERE business_id = $1 AND location_master_id = $2 AND sync_flagged AND status = 'posted') AS flagged_bills,
                (SELECT count(*)::int FROM salesmgmt.sales_register WHERE business_id = $1 AND location_master_id = $2 AND einvoice_status IN ('pending', 'failed') AND status = 'posted') AS einvoice_pending`,
        { bind: [businessId, location.id, q.counter_master_id ?? null], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ id: string; mop_name: string; mop_type: string; mop_upi_vpa: string | null }>(
        `SELECT id, mop_name, mop_type, mop_upi_vpa FROM accounts.mode_of_payment WHERE business_id = $1 AND is_active ORDER BY mop_code`,
        { bind: [businessId], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ group: string; items: number }>(
        `SELECT COALESCE(item_quick_pick_group, 'Other') AS "group", count(*)::int AS items FROM inventorymgmt.item_master
          WHERE business_id = $1 AND is_active AND item_is_quick_pick GROUP BY 1 ORDER BY min(item_quick_pick_sort), 1`,
        { bind: [businessId], type: QueryTypes.SELECT },
      ),
    ]);

    if (q.counter_master_id && !counters.length) {
      throw new BadRequestException({ message: 'Counter not found, inactive or at another location', details: { code: 'COUNTER_NOT_FOUND' } });
    }

    const counter = q.counter_master_id ? counters[0] : null;
    const blockers = [...header.blockers];
    const year = header.financial_year;

    if (settings.require_open_shift && !counter) blockers.push({ code: 'COUNTER_REQUIRED', message: 'Pick a counter: an open shift is required to bill' });
    if (settings.require_open_shift && counter && !counter.shift) blockers.push({ code: 'SHIFT_NOT_OPEN', message: `No open shift on ${counter.counter_name}` });

    return {
      business_date: header.business_date,
      server_time: header.server_time,
      location: { id: location.id, location_name: location.location_name, state_code: location.state_code },
      financial_year: year,
      bill_no: {
        next_bill_num: year ? await peekDocNo(this.sequelize, 'salesmgmt.sales_register', businessId, year.id, settings.bill_number_prefix, salesDocYear(year.fy_label)) : null,
        /** The number is given on save; another counter saving first moves it on. */
        reserved: false,
      },
      gst: header.gst,
      gsp: header.gsp,
      operator: header.operator,
      counter: counter
        ? {
            counter_master_id: counter.id,
            counter_master_code: counter.counter_master_code,
            counter_name: counter.counter_name,
            counter_device_id: counter.counter_device_id,
            receipt_printer: counter.receipt_printer,
            open_shift: counter.shift,
          }
        : null,
      counters: counters.map((c) => ({ counter_master_id: c.id, counter_master_code: c.counter_master_code, counter_name: c.counter_name, has_open_shift: !!c.shift })),
      badges,
      settings: {
        price_includes_tax: settings.price_includes_tax,
        round_off_to: settings.round_off_to,
        max_line_discount_pct: settings.max_line_discount_pct,
        max_bill_discount_pct: settings.max_bill_discount_pct,
        allow_credit_sales: settings.allow_credit_sales,
        require_open_shift: settings.require_open_shift,
        allow_sale_above_mrp: settings.allow_sale_above_mrp,
        scale_barcode_enabled: settings.scale_barcode_enabled,
      },
      payment_modes: mops.map((m) => ({ mode_of_payment_id: m.id, mop_name: m.mop_name, mop_type: m.mop_type, upi_qr_ready: m.mop_type === 'upi' && !!m.mop_upi_vpa })),
      quick_pick_groups: groups,
      can_bill: blockers.length === 0,
      blockers,
    };
  }

  /**
   * The app-shell strip every entry screen shows (POS, sales order, …): business date, FY + quarter
   * ("FY 2024-25 (Q3)"), the location's GSTIN and whether it is live ("GSTN Active"), the e-invoice link
   * ("GSTN Synced"), the signed-in person with designation and roles ("Rajesh Sharma · CFO / Admin"), and the
   * FY / day-closed blockers. Problems come back as blockers, not errors.
   */
  async screenHeader(auth: BusinessAuthUser, location: { id: string; legal_entity_master_id: string }, date: string = todayIst()) {
    const businessId = auth.businessId;
    const [[year], [gst], [person], [dayClosed]] = await Promise.all([
      this.sequelize.query<{ id: string; fy_label: string; start_date: string; end_date: string; status: string }>(
        `SELECT id, fy_label, start_date, end_date, status FROM accounts.financial_year
          WHERE business_id = $1 AND legal_entity_master_id = $2 AND $3::date BETWEEN start_date AND end_date`,
        { bind: [businessId, location.legal_entity_master_id, date], type: QueryTypes.SELECT },
      ),
      this.sequelize.query<{ id: string; gstin: string; is_active: boolean; einvoice_enabled: boolean; ewaybill_enabled: boolean; effective_from: string; effective_to: string | null; has_einvoice_credentials: boolean; last_irn_at: string | null }>(
        `SELECT g.id, g.gstin, g.is_active, g.einvoice_enabled, g.ewaybill_enabled, g.effective_from, g.effective_to,
                (g.einvoice_username IS NOT NULL AND g.einvoice_password_enc IS NOT NULL) AS has_einvoice_credentials,
                (SELECT max(e.created_at) FROM salesmgmt.einvoice_log e WHERE e.business_id = g.business_id AND e.gstin = g.gstin AND e.status IN ('success', 'dry_run')) AS last_irn_at
           FROM mastercreations.location_master l JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
          WHERE l.business_id = $1 AND l.id = $2`,
        { bind: [businessId, location.id], type: QueryTypes.SELECT },
      ),
      auth.principal === 'employee'
        ? this.sequelize.query<{ name: string; code: number | null; designation: string | null; roles: string[] | null }>(
            `SELECT trim(e.first_name || ' ' || coalesce(e.last_name, '')) AS name, e.employee_master_code AS code, e.designation,
                    (SELECT array_agg(DISTINCT r.role_name ORDER BY r.role_name)
                       FROM mastercreations.employee_role_scope s JOIN mastercreations.role_master r ON r.business_id = s.business_id AND r.id = s.role_master_id
                      WHERE s.business_id = e.business_id AND s.employee_master_id = e.id AND s.valid_from <= now() AND (s.valid_to IS NULL OR s.valid_to > now())) AS roles
               FROM mastercreations.employee_master e WHERE e.business_id = $1 AND e.id = $2`,
            { bind: [businessId, auth.employeeId], type: QueryTypes.SELECT },
          )
        : this.sequelize.query<{ name: string; code: number | null; designation: string | null; roles: string[] | null }>(
            `SELECT trim(first_name || ' ' || coalesce(last_name, '')) AS name, NULL::int AS code, NULL::text AS designation, ARRAY['Owner'] AS roles
               FROM mastercreations.owner_master WHERE id = $1`,
            { bind: [auth.ownerId], type: QueryTypes.SELECT },
          ),
      this.sequelize.query<{ id: string }>(
        `SELECT id FROM salesmgmt.day_end_closing WHERE business_id = $1 AND location_master_id = $2 AND business_date = $3::date AND status = 'closed'`,
        { bind: [businessId, location.id, date], type: QueryTypes.SELECT },
      ),
    ]);
    const blockers: { code: string; message: string }[] = [];

    if (!year) blockers.push({ code: 'NO_FINANCIAL_YEAR', message: `No financial year covers ${date}` });
    else if (year.status !== 'open') blockers.push({ code: 'FINANCIAL_YEAR_CLOSED', message: `Financial year ${year.fy_label} is closed` });
    if (dayClosed) blockers.push({ code: 'DAY_CLOSED', message: `Business day ${date} is closed at this location` });

    const quarter = year
      ? Math.floor(((Number(date.slice(0, 4)) - Number(year.start_date.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(year.start_date.slice(5, 7))) / 3) + 1
      : null;
    const gstActive = !!gst && gst.is_active && gst.effective_from <= date && (!gst.effective_to || gst.effective_to >= date);
    const roles = person?.roles ?? [];

    return {
      business_date: date,
      server_time: new Date().toISOString(),
      financial_year: year ? { id: year.id, fy_label: year.fy_label, status: year.status, quarter, quarter_label: `Q${quarter}` } : null,
      gst: gst ? { gst_registration_id: gst.id, gstin: gst.gstin, active: gstActive, einvoice_enabled: gst.einvoice_enabled, ewaybill_enabled: gst.ewaybill_enabled } : null,
      /** E-invoice (IRP) link: provider "nic" sends to the portal, "dry_run" simulates IRNs until NIC API credentials are set; configured also needs this GSTIN's portal user. */
      gsp: this.einvoiceStatus(gst),
      operator: {
        principal: auth.principal,
        actor_id: auth.actorId,
        name: person?.name ?? null,
        employee_master_code: person?.code ?? null,
        designation: person?.designation ?? null,
        roles,
        /** "CFO / Admin": designation and first role, whichever exist. */
        role_label: [person?.designation, roles[0]].filter((x): x is string => !!x).join(' / ') || null,
      },
      day_closed: !!dayClosed,
      blockers,
    };
  }

  /** The "E-Invoice Sync" badge: which IRP link is active and whether this GSTIN can send to it. */
  private einvoiceStatus(gst: { einvoice_enabled: boolean; has_einvoice_credentials: boolean; last_irn_at: string | null } | undefined) {
    const provider = this.config.get<EinvoiceConfig>('einvoice')?.provider ?? 'dry_run';

    return {
      provider,
      configured: !!gst?.einvoice_enabled && (provider === 'dry_run' || gst.has_einvoice_credentials),
      credentials_saved: !!gst?.has_einvoice_credentials,
      last_synced_at: gst?.last_irn_at ?? null,
    };
  }

  /** "Fast Pick & Non-Barcode Items": quick-pick tiles by tab with PLU, price per unit ("₹35.00 /kg"), unit and on-hand. */
  async quickPicks(businessId: string, q: QuickPickQueryDto) {
    const rows = await this.sequelize.query<Row & { group: string }>(
      `SELECT im.id AS item_master_id, im.item_name, im.item_print_name, im.item_plu_code, COALESCE(im.item_quick_pick_group, 'Other') AS "group", im.item_quick_pick_sort,
              u.item_unit_name, u.item_unit_quantity_type, u.item_unit_decimals, im.item_default_mrp,
              COALESCE(im.item_default_sales_rate,
                       (SELECT c.item_child_sales_rate FROM inventorymgmt.item_child_barcode c
                          LEFT JOIN inventorymgmt.stock_register r ON r.business_id = c.business_id AND r.item_child_barcode_id = c.id AND r.location_master_id = $2
                         WHERE c.business_id = im.business_id AND c.item_master_id = im.id AND c.item_child_sales_rate IS NOT NULL
                         ORDER BY (COALESCE(r.item_qty, 0) > 0) DESC, c.created_at DESC LIMIT 1)) AS sale_rate,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = im.business_id AND r.item_master_id = im.id AND r.location_master_id = $2), 0) AS on_hand,
              (SELECT i.storage_key FROM inventorymgmt.item_master_image i WHERE i.business_id = im.business_id AND i.item_master_id = im.id ORDER BY i.is_primary DESC, i.sort_order LIMIT 1) AS image_key
         FROM inventorymgmt.item_master im
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE im.business_id = $1 AND im.is_active AND im.item_is_quick_pick AND ($3::text IS NULL OR COALESCE(im.item_quick_pick_group, 'Other') = $3)
        ORDER BY 5, im.item_quick_pick_sort, im.item_name`,
      { bind: [businessId, q.location_master_id, q.group ?? null], type: QueryTypes.SELECT },
    );
    const groups = new Map<string, Row[]>();

    for (const { group, ...item } of rows) groups.set(group, [...(groups.get(group) ?? []), { ...item, sold_by_weight: item.item_unit_quantity_type === 'weight' }]);

    return [...groups.entries()].map(([group, items]) => ({ group, items }));
  }

  /**
   * Resolves a scanned / typed code (lot barcode, item barcode, product code, PLU, weighing-scale label) to the
   * item, its lots FEFO, price, GST and the schemes it qualifies for ("Scheme: Buy 2 Save ₹6"), without adding
   * anything: the cart then calls the bill preview.
   */
  async scan(auth: BusinessAuthUser, q: PosScanQueryDto) {
    const businessId = auth.businessId;
    const settings = await this.sales.settings(businessId);
    const scale = parseScaleLabel(settings, q.code);
    let itemId: string | null = null;
    let lotId: string | null = null;

    if (scale) {
      const [row] = await this.sequelize.query<{ id: string }>(`SELECT id FROM inventorymgmt.item_master WHERE business_id = $1 AND ltrim(item_plu_code, '0') = ltrim($2, '0') AND $2 ~ '^[0-9]+$'`, {
        bind: [businessId, scale.plu],
        type: QueryTypes.SELECT,
      });

      itemId = row?.id ?? null;
    } else {
      const resolved = await this.sales.resolveCode(businessId, q.code);

      itemId = resolved?.item_master_id ?? null;
      lotId = resolved?.item_child_barcode_id ?? null;
    }

    if (!itemId) throw new NotFoundException({ message: `No item or lot for "${q.code}"`, details: { code: scale ? 'PLU_NOT_FOUND' : 'CODE_NOT_FOUND' } });

    const [item] = await this.sequelize.query<Row & { id: string; is_active: boolean; item_category_id: string | null; item_group_id: string | null; item_sub_group_id: string | null; item_brand_id: string | null; item_default_sales_rate: string | null }>(
      `SELECT im.id, im.item_name, im.item_print_name, im.item_master_product_code, im.item_plu_code, im.item_size, im.is_active, im.item_structure,
              im.item_category_id, im.item_group_id, im.item_sub_group_id, im.item_brand_id, im.item_default_mrp, im.item_default_sales_rate,
              b.item_brand_name, c.item_category_name, h.item_hsn, t.item_tax_rate AS gst_rate, t.item_cess_rate AS cess_rate, u.item_unit_name, u.item_unit_quantity_type,
              im.item_is_batch_tracked, im.item_is_expiry_tracked, im.item_is_serial_tracked
         FROM inventorymgmt.item_master im
         LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
         LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE im.business_id = $1 AND im.id = $2`,
      { bind: [businessId, itemId], type: QueryTypes.SELECT },
    );

    if (!item.is_active) throw new BadRequestException({ message: `${item.item_name} is inactive`, details: { code: 'INACTIVE_REFERENCE' } });

    const lots = await this.sequelize.query<{ item_child_barcode_id: string; item_qty: string; item_child_sales_rate: string | null; item_child_mrp: string | null }>(
      `SELECT c.id AS item_child_barcode_id, c.item_child_barcode, c.batch_no, c.expiry_date, r.item_qty, c.item_child_mrp, c.item_child_sales_rate
         FROM inventorymgmt.stock_register r JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
        WHERE r.business_id = $1 AND r.item_master_id = $2 AND r.location_master_id = $3 AND (r.item_qty > 0 OR c.id = $4)
        ORDER BY c.expiry_date NULLS LAST, c.created_at`,
      { bind: [businessId, itemId, q.location_master_id, lotId], type: QueryTypes.SELECT },
    );
    const firstLot = (lotId ? lots.find((l) => l.item_child_barcode_id === lotId) : undefined) ?? lots[0];
    const rate = firstLot?.item_child_sales_rate ?? item.item_default_sales_rate ?? null;
    let scaleQty: string | null = scale?.qty ?? null;

    if (scale?.amount && rate && D(rate).gt(0)) scaleQty = D(scale.amount).div(rate).toFixed(3);

    const customerTier = q.customer_master_id ? ((await this.sales.customer(businessId, q.customer_master_id)).customer_tier ?? null) : null;
    const rules = await this.schemes.liveRules(businessId, q.location_master_id, pricingMoment(), customerTier);
    const probe = {
      index: 0,
      item_master_id: item.id,
      item_category_id: item.item_category_id,
      item_group_id: item.item_group_id,
      item_sub_group_id: item.item_sub_group_id,
      item_brand_id: item.item_brand_id,
      qty: '1',
      rate: rate ?? '0',
      net: rate ?? '0',
      eligible: true,
    };
    const schemes = rules
      .filter((r) => r.scheme_type !== 'bill_discount' && (matchesTargets(r.buy, probe) || (r.get.length > 0 && matchesTargets(r.get, probe))))
      .map((r) => ({ sales_scheme_id: r.id, scheme_name: r.scheme_name, label: r.scheme_label ?? r.scheme_name, scheme_type: r.scheme_type, buy_qty: r.buy_qty, get_qty: r.get_qty }));

    return {
      code: q.code,
      matched_by: scale ? 'scale_label' : lotId ? 'lot_barcode' : 'item_code',
      item,
      item_child_barcode_id: lotId ?? firstLot?.item_child_barcode_id ?? null,
      sale_rate: rate ? money(rate) : null,
      mrp: firstLot?.item_child_mrp ?? item.item_default_mrp ?? null,
      on_hand: lots.reduce((acc, l) => acc.plus(l.item_qty), D(0)).toFixed(3),
      lots,
      scale: scale ? { plu: scale.plu, qty: scaleQty, amount: scale.amount } : null,
      schemes,
    };
  }

  /**
   * "Search Customer by Mobile / Name [F3]": customers on a mobile number (phone or WhatsApp, exact), or by part of
   * the name, customer code or GSTIN; each with tier, loyalty points and their value, Khata (credit) status and
   * outstanding, GSTIN and address, last visit. found: false = offer "+ Add New Customer" (POST /customer-masters/quick).
   */
  async customerLookup(businessId: string, q: PosCustomerLookupQueryDto) {
    const raw = (q.phone ?? q.q ?? '').trim();

    if (!raw) throw new BadRequestException({ message: 'Give phone or q', details: { code: 'SEARCH_REQUIRED' } });

    // A value that is a phone number is matched exactly; anything else (or q that is not a number) is a text search.
    const phone = /^[+\d][\d\s()-]{5,}$/.test(raw) ? toE164(raw) : null;

    if (q.phone && !phone) throw new BadRequestException({ message: `${q.phone} is not a valid mobile number`, details: { code: 'INVALID_PHONE' } });
    // Numeric customer codes are searched at any length ("7"); names need 2 characters.
    if (!phone && raw.length < 2 && !/^\d$/.test(raw)) throw new BadRequestException({ message: 'Type at least 2 characters', details: { code: 'SEARCH_TOO_SHORT' } });

    const code = /^\d{1,9}$/.test(raw) ? Number(raw) : null;
    const rows = await this.sequelize.query<Row & { customer_loyalty_points: string | number | null }>(
      `SELECT c.id AS customer_master_id, c.customer_master_code, c.customer_name, c.customer_phone, c.customer_whatsapp, c.customer_email, c.customer_type, c.customer_tier,
              c.customer_loyalty_points, c.customer_gstin, c.customer_state_code, c.customer_add1, c.customer_add2, c.customer_city, c.customer_pincode,
              c.customer_allow_credit, c.customer_credit_limit, c.customer_credit_days, c.customer_birthdate,
              COALESCE(s.outstanding, 0) AS outstanding, s.last_bill_at, COALESCE(s.bills, 0) AS bills
         FROM customermgmt.customer_master c
         LEFT JOIN LATERAL (SELECT sum(balance_due) FILTER (WHERE status = 'posted') AS outstanding, max(sale_date_time) AS last_bill_at,
                                   count(*) FILTER (WHERE status = 'posted')::int AS bills
                              FROM salesmgmt.sales_register r WHERE r.business_id = c.business_id AND r.customer_master_id = c.id) s ON true
        WHERE c.business_id = $1 AND c.is_active
          AND CASE WHEN $2::text IS NOT NULL THEN (c.customer_phone = $2 OR c.customer_whatsapp = $2)
                   ELSE (c.customer_name ILIKE $3 OR c.customer_gstin = upper($4) OR c.customer_master_code = $5) END
        ORDER BY (c.customer_phone IS NOT DISTINCT FROM $2) DESC, (c.customer_master_code IS NOT DISTINCT FROM $5) DESC, s.last_bill_at DESC NULLS LAST, c.customer_name
        LIMIT 20`,
      { bind: [businessId, phone, `%${raw.replace(/[\\%_]/g, '\\$&')}%`, raw, code], type: QueryTypes.SELECT },
    );
    const [loyalty] = await this.sequelize.query<{ is_enabled: boolean; point_value: string; min_redeem_points: number }>(
      'SELECT is_enabled, point_value, min_redeem_points FROM customermgmt.loyalty_setting WHERE business_id = $1',
      { bind: [businessId], type: QueryTypes.SELECT },
    );

    return {
      phone,
      query: phone ? null : raw,
      found: rows.length > 0,
      customers: rows.map((r) => {
        const points = D(r.customer_loyalty_points ?? 0);
        const limit = r.customer_credit_limit ? D(r.customer_credit_limit as string) : null;

        return {
          ...r,
          address: [r.customer_add1, r.customer_add2, r.customer_city, r.customer_pincode].filter(Boolean).join(', ') || null,
          loyalty: {
            points: points.toString(),
            value: loyalty ? money(points.times(loyalty.point_value)) : '0.00',
            can_redeem: !!loyalty?.is_enabled && points.gt(0) && points.gte(loyalty.min_redeem_points),
          },
          khata: {
            allowed: !!r.customer_allow_credit,
            outstanding: money(r.outstanding as string),
            available: limit ? money(limit.minus(r.outstanding as string)) : null,
          },
        };
      }),
    };
  }

  /** "UPI / QR": the upi://pay intent for the amount due (the POS renders it as a QR); needs a UPI ID on the payment mode. */
  async upiQr(businessId: string, q: PosUpiQrQueryDto) {
    if (D(q.amount).lte(0)) throw new BadRequestException({ message: 'amount must be greater than zero', details: { code: 'INVALID_AMOUNT' } });

    const [mop] = await this.sequelize.query<{ id: string; mop_name: string; mop_upi_vpa: string | null; mop_upi_payee_name: string | null; business_name: string }>(
      `SELECT m.id, m.mop_name, m.mop_upi_vpa, m.mop_upi_payee_name, b.business_name
         FROM accounts.mode_of_payment m JOIN mastercreations.business_master b ON b.id = m.business_id
        WHERE m.business_id = $1 AND m.is_active AND m.mop_type = 'upi' AND ($2::uuid IS NULL OR m.id = $2)
        ORDER BY (m.mop_upi_vpa IS NOT NULL) DESC, m.mop_code LIMIT 1`,
      { bind: [businessId, q.mode_of_payment_id ?? null], type: QueryTypes.SELECT },
    );

    if (!mop) throw new BadRequestException({ message: 'No active UPI payment mode', details: { code: 'MOP_NOT_FOUND' } });
    if (!mop.mop_upi_vpa) throw new BadRequestException({ message: `Set a UPI ID on payment mode ${mop.mop_name} to show a QR`, details: { code: 'UPI_VPA_REQUIRED' } });

    const payee = mop.mop_upi_payee_name ?? mop.business_name;
    const params = new URLSearchParams({ pa: mop.mop_upi_vpa, pn: payee, am: money(q.amount), cu: 'INR' });

    if (q.note) params.set('tn', q.note);

    return { mode_of_payment_id: mop.id, vpa: mop.mop_upi_vpa, payee_name: payee, amount: money(q.amount), upi_uri: `upi://pay?${params.toString().replace(/\+/g, '%20')}` };
  }
}
