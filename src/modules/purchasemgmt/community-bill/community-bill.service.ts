import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomInt } from 'crypto';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty, rate4 } from '../../../common/utils/money.util';
import { AccountsMasterService } from '../../accounts/accounts-master/accounts-master.service';
import { PurchaseInvoiceRegisterService } from '../purchase-invoice-register/purchase-invoice-register.service';
import { ImportCommunityBillDto, ShareBillDto } from './community-bill.dto';
import { CommunityBillShareModel, CommunityItemMappingModel } from './community-bill.model';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface SharedLine {
  line_no: number;
  item_name: string;
  item_barcode: string | null;
  item_master_product_code: string | null;
  hsn: string | null;
  qty: string;
  rate: string;
  mrp: string | null;
  discount_pct: string;
  gst_rate: string;
  taxable_value: string;
  tax_amount: string;
  row_total: string;
  batch_no: string | null;
  expiry_date: string | null;
}

export interface SharedBill {
  seller_name: string;
  seller_gstin: string | null;
  seller_state_code: string;
  seller_phone: string | null;
  bill_num: string;
  bill_date: string;
  taxable_amount: string;
  tax_amount: string;
  total_amount: string;
  lines: SharedLine[];
}

/**
 * Community Bill Sharing: a seller shares a posted sales bill by code / QR; the buyer previews it (supplier
 * match, automatic product matching, unmatched lines, discrepancies, duplicate-invoice warning) and imports it
 * as a purchase invoice without leaving the purchase screen. Product matches are remembered per supplier.
 */
@Injectable()
export class CommunityBillService {
  constructor(
    @InjectModel(CommunityBillShareModel) private readonly shares: typeof CommunityBillShareModel,
    @InjectModel(CommunityItemMappingModel) private readonly mappings: typeof CommunityItemMappingModel,
    private readonly accounts: AccountsMasterService,
    private readonly invoices: PurchaseInvoiceRegisterService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------------------------------------------------------------- seller

  listShares(businessId: string) {
    return this.shares.findAll({
      where: { business_id: businessId },
      attributes: { exclude: ['payload'] },
      order: [['created_at', 'DESC']],
    });
  }

  async share(auth: BusinessAuthUser, dto: ShareBillDto) {
    return this.sequelize.transaction(async (t) => {
      const [bill] = await this.sequelize.query<Record<string, string>>(
        `SELECT s.id, s.bill_num, s.business_date, s.taxable_amount, s.total_amount, s.status,
                (s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount) AS tax_amount,
                b.business_name, l.state_code, l.phone, g.gstin
           FROM salesmgmt.sales_register s
           JOIN mastercreations.business_master b ON b.id = s.business_id
           JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
           LEFT JOIN mastercreations.gst_registration g ON g.business_id = l.business_id AND g.id = l.gst_registration_id
          WHERE s.business_id = $1 AND s.id = $2`,
        { bind: [auth.businessId, dto.sales_register_id], type: QueryTypes.SELECT, transaction: t },
      );

      if (!bill) throw new NotFoundException({ message: 'Sales bill not found', details: { code: 'SALES_BILL_NOT_FOUND' } });
      if (bill.status !== 'posted') throw new ConflictException({ message: 'Only posted bills can be shared', details: { code: 'INVALID_DOCUMENT_STATUS' } });

      const lines = await this.sequelize.query<SharedLine>(
        `SELECT d.line_no, im.item_name, im.item_master_product_code, h.item_hsn AS hsn,
                COALESCE((SELECT b.item_barcode FROM inventorymgmt.item_barcode b WHERE b.business_id = d.business_id AND b.item_master_id = d.item_master_id ORDER BY b.is_primary DESC LIMIT 1), d.item_barcode) AS item_barcode,
                d.item_qty AS qty, d.item_sale_rate AS rate, d.item_mrp AS mrp, d.discount_pct, d.item_gst_rate AS gst_rate, d.taxable_value,
                (d.cgst_amount + d.sgst_amount + d.igst_amount + d.cess_amount) AS tax_amount, d.item_row_total AS row_total, c.batch_no, c.expiry_date
           FROM salesmgmt.sales_register_details d
           JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
           LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
           LEFT JOIN inventorymgmt.item_child_barcode c ON c.business_id = d.business_id AND c.id = d.item_child_barcode_id
          WHERE d.business_id = $1 AND d.sales_register_id = $2 ORDER BY d.line_no`,
        { bind: [auth.businessId, bill.id], type: QueryTypes.SELECT, transaction: t },
      );
      const payload: SharedBill = {
        seller_name: bill.business_name,
        seller_gstin: bill.gstin,
        seller_state_code: bill.state_code,
        seller_phone: bill.phone,
        bill_num: bill.bill_num,
        bill_date: bill.business_date,
        taxable_amount: bill.taxable_amount,
        tax_amount: money(bill.tax_amount),
        total_amount: bill.total_amount,
        lines,
      };
      const expires = new Date(Date.now() + (dto.valid_days ?? 30) * 86_400_000);
      const code = Array.from({ length: 10 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      const share = await this.shares.create(
        {
          business_id: auth.businessId,
          share_code: code,
          sales_register_id: bill.id,
          seller_gstin: bill.gstin,
          buyer_gstin: dto.buyer_gstin ?? null,
          payload: payload as unknown as Record<string, unknown>,
          expires_at: expires,
          status: 'active',
          created_by: auth.actorId,
        },
        { transaction: t },
      );

      return { share_code: share.share_code, qr_payload: `ZIMPLE-BILL:${share.share_code}`, expires_at: expires, lines: lines.length };
    });
  }

  async revoke(auth: BusinessAuthUser, code: string) {
    const share = await this.shares.findOne({ where: { business_id: auth.businessId, share_code: code.toUpperCase() } });

    if (!share) throw new NotFoundException({ message: 'Share not found', details: { code: 'SHARE_NOT_FOUND' } });
    if (share.status !== 'active') throw new ConflictException({ message: `Share is ${share.status}`, details: { code: 'INVALID_DOCUMENT_STATUS' } });

    await share.update({ status: 'revoked' });

    return { share_code: share.share_code, status: 'revoked' };
  }

  // ---------------------------------------------------------------- buyer

  /** Preview with supplier match, product matching, unmatched lines, discrepancies and duplicate warning. */
  async preview(auth: BusinessAuthUser, rawCode: string) {
    const share = await this.openShare(auth, rawCode);
    const bill = share.payload as unknown as SharedBill;
    const supplier = await this.matchSupplier(auth.businessId, bill.seller_gstin);
    const lines = [];

    for (const line of bill.lines) {
      const match = await this.matchItem(auth.businessId, bill.seller_gstin, line);
      const discrepancies: string[] = [];

      if (match && line.mrp && match.item_default_mrp && !D(line.mrp).eq(match.item_default_mrp)) discrepancies.push(`MRP ${line.mrp} differs from ours (${match.item_default_mrp})`);
      if (match && !D(line.gst_rate).eq(match.item_tax_rate)) discrepancies.push(`GST ${D(line.gst_rate).toFixed(2)}% differs from our slab (${D(match.item_tax_rate).toFixed(2)}%)`);

      lines.push({ ...line, match_type: match?.match_type ?? null, item_master_id: match?.id ?? null, item_name_ours: match?.item_name ?? null, discrepancies });
    }

    const duplicate = supplier ? await this.findDuplicate(auth.businessId, supplier.id, bill.bill_num, share.share_code) : null;

    return {
      share_code: share.share_code,
      bill: { ...bill, lines: undefined },
      supplier: supplier ? { account_master_id: supplier.id, acc_name: supplier.acc_name, matched_by: 'gstin' } : null,
      supplier_action: supplier ? 'matched' : bill.seller_gstin ? 'create_supplier' : 'select_supplier',
      lines,
      unmatched_lines: lines.filter((l) => !l.item_master_id).map((l) => l.line_no),
      duplicate_warning: duplicate ? { purchase_invoice_register_id: duplicate.id, purchase_invoice_no: duplicate.purchase_invoice_no, status: duplicate.status } : null,
    };
  }

  /** Imports the shared bill as a purchase invoice (draft, or posted with post: true). */
  async import(auth: BusinessAuthUser, rawCode: string, dto: ImportCommunityBillDto) {
    const share = await this.openShare(auth, rawCode);
    const bill = share.payload as unknown as SharedBill;
    let supplier = await this.matchSupplier(auth.businessId, bill.seller_gstin);
    const supplierCreated = !supplier;

    if (!supplier) {
      if (!dto.create_supplier || !bill.seller_gstin) {
        throw new BadRequestException({ message: 'Supplier not found; send create_supplier: true to add it from the seller details', details: { code: 'SUPPLIER_NOT_MATCHED' } });
      }
      supplier = await this.accounts.createSupplier(auth, { acc_name: bill.seller_name, acc_gstin: bill.seller_gstin, acc_phone: bill.seller_phone ?? undefined } as never);
    }

    const duplicate = await this.findDuplicate(auth.businessId, supplier.id, bill.bill_num, share.share_code);

    if (duplicate) {
      throw new ConflictException({
        message: `Bill ${bill.bill_num} of this supplier is already entered (${duplicate.purchase_invoice_no})`,
        details: { code: 'DUPLICATE_SUPPLIER_BILL', purchase_invoice_register_id: duplicate.id },
      });
    }

    const overrides = new Map((dto.mappings ?? []).map((m) => [m.line_no, m.item_master_id]));
    const lines = [];

    for (const line of bill.lines) {
      const itemId = overrides.get(line.line_no) ?? (await this.matchItem(auth.businessId, bill.seller_gstin, line))?.id;

      if (!itemId) throw new BadRequestException({ message: `Line ${line.line_no} (${line.item_name}) is not matched to an item`, details: { code: 'UNMATCHED_LINE', line_no: line.line_no } });

      lines.push({
        item_master_id: itemId,
        item_barcode: line.item_barcode ?? undefined,
        item_child_qty: qty(line.qty),
        // Seller's taxable value per unit = our pre-tax purchase rate.
        item_child_purchase_rate: rate4(D(line.taxable_value).div(line.qty)),
        item_child_mrp: line.mrp ?? undefined,
        batch_no: line.batch_no ?? undefined,
        expiry_date: line.expiry_date ?? undefined,
      });

      if (bill.seller_gstin && overrides.has(line.line_no)) await this.remember(auth.businessId, bill.seller_gstin, line, itemId);
    }

    const invoice = await this.invoices.create(auth, {
      location_master_id: dto.location_master_id,
      account_master_id: supplier.id,
      purchase_invoice_no: bill.bill_num.slice(0, 30),
      purchase_invoice_date: dto.purchase_invoice_date ?? bill.bill_date,
      remarks: `Imported from community bill ${share.share_code}`,
      post: dto.post,
      lines,
    } as never);

    await this.sequelize.transaction(async (t) => {
      await this.sequelize.query('UPDATE purchasemgmt.purchase_invoice_register SET community_share_code = $3 WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, invoice.id, share.share_code],
        transaction: t,
      });
      await this.sequelize.query(
        `UPDATE purchasemgmt.community_bill_share SET status = 'imported', imported_by_business_id = $2, imported_purchase_invoice_id = $3, imported_at = now() WHERE share_code = $1`,
        { bind: [share.share_code, auth.businessId, invoice.id], transaction: t },
      );
    });

    return { purchase_invoice: invoice, supplier_created: supplierCreated };
  }

  // ---------------------------------------------------------------- internals

  private async openShare(auth: BusinessAuthUser, rawCode: string) {
    const code = rawCode.replace(/^ZIMPLE-BILL:/i, '').trim().toUpperCase();
    const share = await this.shares.findOne({ where: { share_code: code } });

    if (!share) throw new NotFoundException({ message: 'No shared bill for this code', details: { code: 'SHARE_NOT_FOUND' } });
    if (share.status !== 'active') throw new ConflictException({ message: `This shared bill is ${share.status}`, details: { code: 'SHARE_NOT_ACTIVE' } });
    if (share.expires_at && new Date(share.expires_at) < new Date()) throw new ConflictException({ message: 'This shared bill has expired', details: { code: 'SHARE_EXPIRED' } });
    if (share.business_id === auth.businessId) throw new BadRequestException({ message: 'You cannot import your own bill', details: { code: 'OWN_BILL' } });

    if (share.buyer_gstin) {
      const [own] = await this.sequelize.query<{ n: number }>('SELECT count(*)::int AS n FROM mastercreations.gst_registration WHERE business_id = $1 AND gstin = $2', {
        bind: [auth.businessId, share.buyer_gstin],
        type: QueryTypes.SELECT,
      });

      if (!own.n) throw new ForbiddenException({ message: 'This bill was shared with another buyer', details: { code: 'SHARE_BUYER_MISMATCH' } });
    }

    return share;
  }

  private async matchSupplier(businessId: string, gstin: string | null) {
    if (!gstin) return null;

    const [row] = await this.sequelize.query<{ id: string; acc_name: string }>(
      `SELECT a.id, a.acc_name FROM accounts.accounts_master a JOIN accounts.accounts_group g ON g.business_id = a.business_id AND g.id = a.accounts_group_id
        WHERE a.business_id = $1 AND a.acc_gstin = $2 AND g.acc_grp_key = 'sundry_creditors' AND a.is_active LIMIT 1`,
      { bind: [businessId, gstin], type: QueryTypes.SELECT },
    );

    return row ?? null;
  }

  /** Remembered mapping → barcode → product code → exact name. */
  private async matchItem(businessId: string, sellerGstin: string | null, line: SharedLine, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ id: string; item_name: string; item_default_mrp: string | null; item_tax_rate: string; match_type: string }>(
      `SELECT im.id, im.item_name, im.item_default_mrp, t.item_tax_rate, m.match_type
         FROM (
           SELECT item_master_id, 'remembered' AS match_type, 1 AS rank FROM purchasemgmt.community_item_mapping
            WHERE business_id = $1 AND supplier_gstin = $2 AND supplier_item_key IN ($3, $4)
           UNION ALL SELECT item_master_id, 'barcode', 2 FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode = $3
           UNION ALL SELECT id, 'product_code', 3 FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = $5
           UNION ALL SELECT id, 'name', 4 FROM inventorymgmt.item_master WHERE business_id = $1 AND lower(item_name) = lower($6)) m
         JOIN inventorymgmt.item_master im ON im.business_id = $1 AND im.id = m.item_master_id AND im.is_active
         JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
        ORDER BY m.rank LIMIT 1`,
      { bind: [businessId, sellerGstin ?? '', line.item_barcode ?? '', this.nameKey(line.item_name), line.item_master_product_code ?? '', line.item_name], type: QueryTypes.SELECT, transaction },
    );

    return row ?? null;
  }

  private async remember(businessId: string, sellerGstin: string, line: SharedLine, itemId: string) {
    const key = line.item_barcode || this.nameKey(line.item_name);

    await this.sequelize.query(
      `INSERT INTO purchasemgmt.community_item_mapping (business_id, supplier_gstin, supplier_item_key, item_master_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (business_id, supplier_gstin, supplier_item_key) DO UPDATE SET item_master_id = EXCLUDED.item_master_id, updated_at = now()`,
      { bind: [businessId, sellerGstin, key.slice(0, 120), itemId] },
    );
  }

  private nameKey(name: string) {
    return `name:${name.trim().toLowerCase().replace(/\s+/g, ' ')}`.slice(0, 120);
  }

  private async findDuplicate(businessId: string, supplierId: string, billNum: string, code: string) {
    const [row] = await this.sequelize.query<{ id: string; purchase_invoice_no: string; status: string }>(
      `SELECT id, purchase_invoice_no, status FROM purchasemgmt.purchase_invoice_register
        WHERE business_id = $1 AND status <> 'cancelled' AND ((account_master_id = $2 AND purchase_invoice_no = $3) OR community_share_code = $4) LIMIT 1`,
      { bind: [businessId, supplierId, billNum.slice(0, 30), code], type: QueryTypes.SELECT },
    );

    return row ?? null;
  }
}
