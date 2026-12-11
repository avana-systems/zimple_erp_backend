import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { sqlPage } from '../../../common/utils/sql-page.util';
import { MediaStorageService } from '../../media/media-storage.service';
import { ItemCatalogQueryDto, ItemCatalogSummaryQueryDto } from './item-master.dto';
import { ItemTrackingType, trackingTypeOf } from './item-master.interface';

export interface ItemCatalogRow {
  id: string;
  item_master_code: number;
  item_name: string;
  item_print_name: string | null;
  item_master_product_code: string | null;
  item_structure: string;
  item_tracking_type: ItemTrackingType;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  item_is_serial_tracked: boolean;
  is_active: boolean;
  item_default_mrp: string | null;
  item_default_sales_rate: string | null;
  item_hsn: string | null;
  item_category_name: string | null;
  item_group_name: string | null;
  item_sub_group_name: string | null;
  category_path: string | null;
  item_brand_name: string | null;
  item_unit_name: string;
  item_unit_uqc_code: string | null;
  primary_barcode: string | null;
  primary_image_url: string | null;
  /** Stock (all locations, or ?location_master_id); for a bundle, how many can be made from component stock. */
  on_hand: string;
  updated_at: Date;
}

const ORDER: Record<NonNullable<ItemCatalogQueryDto['sort']>, string> = {
  name: 'x.item_name ASC, x.item_master_code ASC',
  code: 'x.item_master_code ASC',
  recent: 'x.updated_at DESC, x.item_master_code DESC',
  stock_desc: 'x.on_hand DESC, x.item_name ASC',
  stock_asc: 'x.on_hand ASC, x.item_name ASC',
};

/** The "Item Catalog" side panel: searchable item cards with HSN, category path, price, barcode and stock. */
@Injectable()
export class ItemCatalogService {
  constructor(
    private readonly sequelize: Sequelize,
    private readonly storage: MediaStorageService,
  ) {}

  async list(businessId: string, q: ItemCatalogQueryDto): Promise<PaginationResponse<ItemCatalogRow>> {
    const bind: unknown[] = [businessId, q.location_master_id ?? null];
    const where: string[] = ['im.business_id = $1'];
    const param = (value: unknown) => {
      bind.push(value);

      return `$${bind.length}`;
    };

    if (q.is_active !== undefined) where.push(`im.is_active = ${param(q.is_active)}`);
    if (q.item_brand_id) where.push(`im.item_brand_id = ${param(q.item_brand_id)}`);
    if (q.item_structure) where.push(`im.item_structure = ${param(q.item_structure)}`);
    for (const key of ['item_category_id', 'item_group_id', 'item_sub_group_id'] as const) {
      if (!q[key]) continue;

      const p = param(q[key]);

      where.push(
        `(im.${key} = ${p} OR EXISTS (SELECT 1 FROM inventorymgmt.item_master_category_link cl WHERE cl.business_id = im.business_id AND cl.item_master_id = im.id AND cl.${key} = ${p}))`,
      );
    }
    if (q.tracking_type === 'hybrid') where.push(`im.item_structure = 'bundle'`);
    if (q.tracking_type === 'advanced') where.push(`im.item_structure <> 'bundle' AND (im.item_is_batch_tracked OR im.item_is_expiry_tracked)`);
    if (q.tracking_type === 'simple') where.push(`im.item_structure <> 'bundle' AND NOT im.item_is_batch_tracked AND NOT im.item_is_expiry_tracked`);
    if (q.search) {
      const like = param(`%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      const exact = param(q.search);

      where.push(
        `(im.item_name ILIKE ${like} OR im.item_print_name ILIKE ${like} OR im.item_alias ILIKE ${like} OR im.item_master_product_code ILIKE ${like}
          OR EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = im.business_id AND b.item_master_id = im.id AND b.item_barcode = ${exact})
          OR EXISTS (SELECT 1 FROM inventorymgmt.item_child_barcode c WHERE c.business_id = im.business_id AND c.item_master_id = im.id AND c.item_child_barcode = ${exact}))`,
      );
    }

    const outer = q.in_stock === undefined ? 'true' : q.in_stock ? 'x.on_hand > 0' : 'x.on_hand <= 0';
    const page = await sqlPage<ItemCatalogRow & { primary_image_key: string | null }>(
      this.sequelize,
      `SELECT x.* FROM (${this.baseSql(where.join(' AND '))}) x WHERE ${outer}`,
      bind,
      ORDER[q.sort ?? 'name'],
      q.page,
      q.pageSize,
    );

    return {
      ...page,
      data: page.data.map(({ primary_image_key, ...row }) => ({
        ...row,
        item_tracking_type: trackingTypeOf(row as never),
        category_path: [row.item_category_name, row.item_group_name, row.item_sub_group_name].filter(Boolean).join(' > ') || null,
        primary_image_url: primary_image_key ? this.storage.url(primary_image_key) : null,
      })),
    } as PaginationResponse<ItemCatalogRow>;
  }

  /** Header counts ("1,428 Active SKUs in Stock") and the category filter chips ("Edible Oils (184)"). */
  async summary(businessId: string, q: ItemCatalogSummaryQueryDto) {
    const base = this.baseSql('im.business_id = $1');
    const bind = [businessId, q.location_master_id ?? null];
    const [totals] = await this.sequelize.query<Record<string, number>>(
      `SELECT count(*) FILTER (WHERE x.is_active)::int AS active_skus,
              count(*) FILTER (WHERE x.is_active AND x.on_hand > 0)::int AS active_skus_in_stock,
              count(*) FILTER (WHERE x.is_active AND x.on_hand <= 0)::int AS active_skus_out_of_stock,
              count(*) FILTER (WHERE NOT x.is_active)::int AS inactive_skus,
              count(*) FILTER (WHERE x.is_active AND x.item_structure = 'bundle')::int AS hybrid_skus,
              count(*) FILTER (WHERE x.is_active AND x.item_structure <> 'bundle' AND (x.item_is_batch_tracked OR x.item_is_expiry_tracked))::int AS advanced_skus,
              count(*) FILTER (WHERE x.is_active AND x.item_hsn IS NULL)::int AS active_skus_without_hsn
         FROM (${base}) x`,
      { bind, type: QueryTypes.SELECT },
    );
    const categories = await this.sequelize.query<{ item_category_id: string | null; item_category_name: string | null; item_count: number; in_stock_count: number }>(
      `SELECT x.item_category_id, x.item_category_name, count(*)::int AS item_count, count(*) FILTER (WHERE x.on_hand > 0)::int AS in_stock_count
         FROM (${base}) x WHERE x.is_active
        GROUP BY x.item_category_id, x.item_category_name ORDER BY x.item_category_name NULLS LAST`,
      { bind, type: QueryTypes.SELECT },
    );

    return { ...totals, categories };
  }

  /**
   * One row per item with its display fields and stock. $1 = business, $2 = location (null = all locations).
   * Bundle stock = the fewest bundles any component's stock allows.
   */
  private baseSql(where: string): string {
    return `
      WITH stock AS (
        SELECT r.item_master_id, sum(r.item_qty) AS qty FROM inventorymgmt.stock_register r
         WHERE r.business_id = $1 AND ($2::uuid IS NULL OR r.location_master_id = $2::uuid) GROUP BY r.item_master_id
      )
      SELECT im.id, im.item_master_code, im.item_name, im.item_print_name, im.item_master_product_code, im.item_structure,
             im.item_is_batch_tracked, im.item_is_expiry_tracked, im.item_is_serial_tracked, im.is_active,
             im.item_default_mrp, im.item_default_sales_rate, im.parent_item_master_id, im.item_category_id, im.updated_at,
             h.item_hsn, c.item_category_name, g.item_group_name, sg.item_sub_group_name, b.item_brand_name, u.item_unit_name, u.item_unit_uqc_code,
             (SELECT bc.item_barcode FROM inventorymgmt.item_barcode bc WHERE bc.business_id = im.business_id AND bc.item_master_id = im.id
               ORDER BY bc.is_primary DESC, bc.item_barcode_code LIMIT 1) AS primary_barcode,
             (SELECT img.storage_key FROM inventorymgmt.item_master_image img WHERE img.business_id = im.business_id AND img.item_master_id = im.id
               ORDER BY img.is_primary DESC, img.sort_order LIMIT 1) AS primary_image_key,
             CASE WHEN im.item_structure = 'bundle' THEN
                    COALESCE((SELECT min(floor(COALESCE(s2.qty, 0) / k.component_qty)) FROM inventorymgmt.item_bundle_component k
                               LEFT JOIN stock s2 ON s2.item_master_id = k.component_item_master_id
                              WHERE k.business_id = im.business_id AND k.bundle_item_master_id = im.id), 0)
                  ELSE COALESCE(s.qty, 0) END::numeric(18, 3) AS on_hand
        FROM inventorymgmt.item_master im
        JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        LEFT JOIN stock s ON s.item_master_id = im.id
        LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
        LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
        LEFT JOIN inventorymgmt.item_group g ON g.business_id = im.business_id AND g.id = im.item_group_id
        LEFT JOIN inventorymgmt.item_sub_group sg ON sg.business_id = im.business_id AND sg.id = im.item_sub_group_id
        LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
       WHERE ${where}`;
  }
}
