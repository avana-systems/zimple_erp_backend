import { Injectable, Logger } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { ActorPermissionService } from '../../common/auth/actor-permission.service';
import { GlobalSearchQueryDto, SEARCH_GROUPS, SearchGroup } from './search.dto';

/** One hit: what the palette shows, plus the API path that opens it. */
export interface SearchHit {
  id: string;
  title: string;
  subtitle: string | null;
  date: string | null;
  amount: string | null;
  status: string | null;
  resource: string;
}

interface GroupDef {
  label: string;
  /** View permission the caller needs for this group to be searched at all. */
  permission: string;
  /** API path of a hit, from its id. */
  resource: (id: string) => string;
  /**
   * Binds: $1 business, $2 '%q%' (escaped), $3 q as typed, $4 'q%' (escaped), $5 limit.
   * Columns: id, title, subtitle, date, amount, status.
   */
  sql: string;
}

const GROUPS: Record<SearchGroup, GroupDef> = {
  sales_bills: {
    label: 'Sales Bills',
    permission: 'salesmgmt.bill.view',
    resource: (id) => `/sales-registers/${id}`,
    sql: `SELECT s.id, s.bill_num AS title, COALESCE(s.customer_name, c.customer_name) AS subtitle, s.business_date::text AS date, s.total_amount::text AS amount, s.status
            FROM salesmgmt.sales_register s
            LEFT JOIN customermgmt.customer_master c ON c.business_id = s.business_id AND c.id = s.customer_master_id
           WHERE s.business_id = $1 AND (s.bill_num ILIKE $2 OR s.customer_name ILIKE $2 OR c.customer_name ILIKE $2 OR c.customer_phone ILIKE $2
                 OR s.irn_ack_no = $3 OR s.eway_bill_no = $3)
           ORDER BY (s.bill_num ILIKE $3) DESC, (s.bill_num ILIKE $4) DESC, s.sale_date_time DESC LIMIT $5`,
  },
  sales_orders: {
    label: 'Sales Orders',
    permission: 'salesmgmt.order.view',
    resource: (id) => `/sales-orders/${id}`,
    sql: `SELECT o.id, o.order_num AS title,
                 concat_ws(' · ', o.customer_name, CASE WHEN o.customer_po_ref IS NOT NULL THEN 'PO ' || o.customer_po_ref END) AS subtitle,
                 o.order_date::text AS date, o.total_amount::text AS amount, o.status
            FROM salesmgmt.sales_order_register o
           WHERE o.business_id = $1 AND (o.order_num ILIKE $2 OR o.customer_name ILIKE $2 OR o.customer_po_ref ILIKE $2)
           ORDER BY (o.order_num ILIKE $3) DESC, (o.order_num ILIKE $4) DESC, o.order_date DESC, o.created_at DESC LIMIT $5`,
  },
  sales_quotations: {
    label: 'Quotations',
    permission: 'salesmgmt.quotation.view',
    resource: (id) => `/sales-quotations/${id}`,
    sql: `SELECT q.id, q.quotation_num AS title, concat_ws(' · ', q.customer_name, q.reference_no) AS subtitle, q.quotation_date::text AS date,
                 q.total_amount::text AS amount, q.status
            FROM salesmgmt.sales_quotation_register q
           WHERE q.business_id = $1 AND (q.quotation_num ILIKE $2 OR q.customer_name ILIKE $2 OR q.reference_no ILIKE $2)
           ORDER BY (q.quotation_num ILIKE $3) DESC, (q.quotation_num ILIKE $4) DESC, q.quotation_date DESC, q.created_at DESC LIMIT $5`,
  },
  sales_returns: {
    label: 'Sales Returns',
    permission: 'salesmgmt.return.view',
    resource: (id) => `/sales-returns/${id}`,
    sql: `SELECT r.id, r.return_bill_num AS title, concat_ws(' · ', c.customer_name, CASE WHEN r.bill_num IS NOT NULL THEN 'Bill ' || r.bill_num END) AS subtitle,
                 r.business_date::text AS date, r.total_amount::text AS amount, r.status
            FROM salesmgmt.sales_return_register r
            LEFT JOIN customermgmt.customer_master c ON c.business_id = r.business_id AND c.id = r.customer_master_id
           WHERE r.business_id = $1 AND (r.return_bill_num ILIKE $2 OR r.bill_num ILIKE $2 OR c.customer_name ILIKE $2)
           ORDER BY (r.return_bill_num ILIKE $3) DESC, (r.return_bill_num ILIKE $4) DESC, r.sale_return_date_time DESC LIMIT $5`,
  },
  purchase_invoices: {
    label: 'Purchase Invoices',
    permission: 'purchasemgmt.invoice.view',
    resource: (id) => `/purchase-invoices/${id}`,
    sql: `SELECT p.id, COALESCE(p.purchase_entry_no, p.purchase_invoice_no, 'Draft') AS title,
                 concat_ws(' · ', a.acc_name, CASE WHEN p.purchase_invoice_no IS NOT NULL THEN 'Bill ' || p.purchase_invoice_no END) AS subtitle,
                 p.purchase_invoice_date::text AS date, p.net_amount::text AS amount, p.status
            FROM purchasemgmt.purchase_invoice_register p
            LEFT JOIN accounts.accounts_master a ON a.business_id = p.business_id AND a.id = p.account_master_id
           WHERE p.business_id = $1 AND (p.purchase_entry_no ILIKE $2 OR p.purchase_invoice_no ILIKE $2 OR a.acc_name ILIKE $2
                 OR p.supplier_gstin = upper($3) OR p.eway_bill_no = $3)
           ORDER BY (p.purchase_entry_no ILIKE $3 OR p.purchase_invoice_no ILIKE $3) DESC, (p.purchase_entry_no ILIKE $4 OR p.purchase_invoice_no ILIKE $4) DESC, p.purchase_invoice_date DESC, p.created_at DESC LIMIT $5`,
  },
  purchase_orders: {
    label: 'Purchase Orders',
    permission: 'purchasemgmt.order.view',
    resource: (id) => `/purchase-orders/${id}`,
    sql: `SELECT p.id, COALESCE(p.purchase_order_no, 'Draft') AS title, a.acc_name AS subtitle, p.purchase_order_date::text AS date, p.net_amount::text AS amount, p.status
            FROM purchasemgmt.purchase_order_register p
            LEFT JOIN accounts.accounts_master a ON a.business_id = p.business_id AND a.id = p.account_master_id
           WHERE p.business_id = $1 AND (p.purchase_order_no ILIKE $2 OR a.acc_name ILIKE $2)
           ORDER BY (p.purchase_order_no ILIKE $3) DESC, (p.purchase_order_no ILIKE $4) DESC, p.purchase_order_date DESC, p.created_at DESC LIMIT $5`,
  },
  customers: {
    label: 'Customers',
    permission: 'customermgmt.customer.view',
    resource: (id) => `/customer-masters/${id}`,
    sql: `SELECT c.id, c.customer_name AS title,
                 concat_ws(' · ', '#' || c.customer_master_code, c.customer_phone, c.customer_gstin, c.customer_city) AS subtitle,
                 NULL::text AS date, NULL::text AS amount, CASE WHEN c.is_active THEN c.customer_type ELSE 'inactive' END AS status
            FROM customermgmt.customer_master c
           WHERE c.business_id = $1 AND (c.customer_name ILIKE $2 OR c.customer_phone ILIKE $2 OR c.customer_whatsapp ILIKE $2 OR c.customer_gstin = upper($3)
                 OR c.customer_master_code::text = $3)
           ORDER BY c.is_active DESC, (c.customer_name ILIKE $4) DESC, c.customer_name LIMIT $5`,
  },
  accounts: {
    label: 'Accounts',
    permission: 'accounts.accounts_master.view',
    resource: (id) => `/accounts-masters/${id}`,
    sql: `SELECT a.id, a.acc_name AS title, concat_ws(' · ', g.acc_grp_name, a.acc_gstin, a.acc_mob, a.acc_city) AS subtitle,
                 NULL::text AS date, NULL::text AS amount, CASE WHEN a.is_active THEN 'active' ELSE 'inactive' END AS status
            FROM accounts.accounts_master a
            LEFT JOIN accounts.accounts_group g ON g.business_id = a.business_id AND g.id = a.accounts_group_id
           WHERE a.business_id = $1 AND (a.acc_name ILIKE $2 OR a.acc_gstin = upper($3) OR a.acc_mob ILIKE $2 OR a.acc_phone ILIKE $2 OR a.acc_pan = upper($3))
           ORDER BY a.is_active DESC, (a.acc_name ILIKE $4) DESC, a.acc_name LIMIT $5`,
  },
  items: {
    label: 'Items',
    permission: 'inventorymgmt.item.view',
    resource: (id) => `/item-masters/${id}`,
    sql: `SELECT im.id, im.item_name AS title, concat_ws(' · ', im.item_master_product_code, CASE WHEN h.item_hsn IS NOT NULL THEN 'HSN ' || h.item_hsn END, b.item_brand_name) AS subtitle,
                 NULL::text AS date, im.item_default_sales_rate::text AS amount, CASE WHEN im.is_active THEN 'active' ELSE 'inactive' END AS status
            FROM inventorymgmt.item_master im
            LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
            LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
           WHERE im.business_id = $1 AND (im.item_name ILIKE $2 OR im.item_print_name ILIKE $2 OR im.item_alias ILIKE $2 OR b.item_brand_name ILIKE $2
                 OR im.item_master_product_code = $3 OR (h.item_hsn LIKE $4 AND $3 ~ '^[0-9]{4,8}$')
                 OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode bc WHERE bc.business_id = im.business_id AND bc.item_master_id = im.id AND bc.item_barcode = $3)
                 OR EXISTS (SELECT 1 FROM inventorymgmt.item_child_barcode cb WHERE cb.business_id = im.business_id AND cb.item_master_id = im.id AND cb.item_child_barcode = $3))
           ORDER BY im.is_active DESC, (im.item_master_product_code = $3) DESC, (im.item_name ILIKE $4) DESC, im.item_name LIMIT $5`,
  },
  hsn: {
    label: 'HSN / SAC',
    permission: 'inventorymgmt.item.view',
    resource: (id) => `/item-hsns/${id}`,
    sql: `SELECT h.id, h.item_hsn AS title,
                 concat_ws(' · ', h.item_hsn_desc, CASE WHEN t.item_tax_rate IS NOT NULL THEN 'GST ' || (t.item_tax_rate::float8)::text || '%' END,
                           (SELECT count(*) FROM inventorymgmt.item_master im WHERE im.business_id = h.business_id AND im.item_hsn_id = h.id AND im.is_active) || ' items') AS subtitle,
                 NULL::text AS date, NULL::text AS amount, CASE WHEN h.is_active THEN 'active' ELSE 'inactive' END AS status
            FROM inventorymgmt.item_hsn h
            LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = h.business_id AND t.id = h.item_tax_master_id
           WHERE h.business_id = $1 AND (h.item_hsn LIKE $4 OR h.item_hsn_desc ILIKE $2)
           ORDER BY h.is_active DESC, (h.item_hsn = $3) DESC, h.item_hsn LIMIT $5`,
  },
};

/**
 * ⌘K global search over documents, parties, ledgers, items and HSN codes. Only groups whose view permission the
 * caller holds are searched (owners: all). Groups run independently: one that fails is reported as unavailable
 * instead of failing the whole palette.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    private readonly sequelize: Sequelize,
    private readonly permissions: ActorPermissionService,
  ) {}

  async search(auth: BusinessAuthUser, q: GlobalSearchQueryDto) {
    const text = q.q.trim();
    const wanted = q.types?.length ? [...new Set(q.types)] : [...SEARCH_GROUPS];
    const limit = q.limit ?? 5;
    const escaped = text.replace(/[\\%_]/g, '\\$&');
    const allowed = await this.permissions.heldOf(auth, [...new Set(wanted.map((g) => GROUPS[g].permission))]);
    const groups = wanted.filter((g) => allowed.has(GROUPS[g].permission));

    const settled = await Promise.allSettled(
      groups.map((g) =>
        this.sequelize.query<Omit<SearchHit, 'resource'>>(GROUPS[g].sql, {
          bind: [auth.businessId, `%${escaped}%`, text, `${escaped}%`, limit],
          type: QueryTypes.SELECT,
        }),
      ),
    );

    const out = groups.map((g, i) => {
      const r = settled[i];

      if (r.status === 'rejected') {
        this.logger.warn(`search group ${g} failed: ${(r.reason as Error)?.message}`);

        return { type: g, label: GROUPS[g].label, available: false, hits: [] as SearchHit[] };
      }

      return {
        type: g,
        label: GROUPS[g].label,
        available: true,
        hits: r.value.map((h): SearchHit => ({ ...h, resource: GROUPS[g].resource(h.id) })),
      };
    });

    return {
      q: text,
      total: out.reduce((acc, g) => acc + g.hits.length, 0),
      groups: out.filter((g) => g.hits.length > 0 || !g.available),
      /** Groups skipped for want of a view permission. */
      not_permitted: wanted.filter((g) => !allowed.has(GROUPS[g].permission)),
    };
  }
}
