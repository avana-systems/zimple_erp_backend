import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { ItemBulkService } from '../item-bulk/item-bulk.service';
import { ContributeToPoolDto, ImportFromPoolDto, ProductPoolQueryDto } from './product-pool.dto';

/**
 * Common product pool (SRD 5.11): a catalogue shared by every business. Search it, import products as items
 * (masters resolved or created like a bulk import), or contribute our own items for others to reuse.
 */
@Injectable()
export class ProductPoolService {
  constructor(
    private readonly bulk: ItemBulkService,
    private readonly sequelize: Sequelize,
  ) {}

  search(businessId: string, q: ProductPoolQueryDto) {
    const w = new SqlWhere('p.is_active')
      .add('p.barcode = ?', q.barcode)
      .add('(p.product_name ILIKE ? OR p.brand_name ILIKE ? OR p.barcode = ?)', q.search ? `%${q.search}%` : undefined);

    w.bind.push(businessId);

    return sqlPage(
      this.sequelize,
      `SELECT p.*, EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = $${w.bind.length} AND b.item_barcode = p.barcode) AS already_imported
         FROM main.central_data_product_pool p WHERE ${w.sql}`,
      w.bind,
      'p.is_verified DESC, p.product_name',
      q.page,
      q.pageSize,
    );
  }

  async import(auth: BusinessAuthUser, dto: ImportFromPoolDto) {
    const rows = await this.sequelize.query<{ id: string; product_name: string; brand_name: string | null; category_name: string | null; unit_name: string | null; hsn_code: string | null; gst_rate: string; mrp: string | null; barcode: string | null }>(
      'SELECT * FROM main.central_data_product_pool WHERE id = ANY($1::uuid[]) AND is_active',
      { bind: [dto.ids], type: QueryTypes.SELECT },
    );

    if (!rows.length) throw new BadRequestException({ message: 'No pool products found', details: { code: 'POOL_PRODUCT_NOT_FOUND' } });

    return this.bulk.import(auth, {
      create_missing_masters: true,
      rows: rows.map((r) => ({
        item_name: r.product_name,
        unit: r.unit_name ?? undefined,
        gst_rate: r.gst_rate,
        category: r.category_name ?? undefined,
        brand: r.brand_name ?? undefined,
        hsn: r.hsn_code ?? undefined,
        barcode: r.barcode ?? undefined,
        mrp: r.mrp ?? undefined,
      })),
    });
  }

  /** Adds (or refreshes, while unverified) a pool entry from one of our items with a barcode. */
  async contribute(auth: BusinessAuthUser, dto: ContributeToPoolDto) {
    const [item] = await this.sequelize.query<Record<string, string | null>>(
      `SELECT im.item_name, im.item_default_mrp, im.item_size, b.item_barcode, br.item_brand_name, c.company_name, cat.item_category_name, u.item_unit_name, h.item_hsn, t.item_tax_rate
         FROM inventorymgmt.item_master im
         LEFT JOIN inventorymgmt.item_barcode b ON b.business_id = im.business_id AND b.item_master_id = im.id AND b.is_primary
         LEFT JOIN inventorymgmt.item_brand br ON br.business_id = im.business_id AND br.id = im.item_brand_id
         LEFT JOIN inventorymgmt.company c ON c.business_id = br.business_id AND c.id = br.company_id
         LEFT JOIN inventorymgmt.item_category cat ON cat.business_id = im.business_id AND cat.id = im.item_category_id
         LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
        WHERE im.business_id = $1 AND im.id = $2`,
      { bind: [auth.businessId, dto.item_master_id], type: QueryTypes.SELECT },
    );

    if (!item) throw new BadRequestException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });
    if (!item.item_barcode) throw new BadRequestException({ message: 'Only items with a primary barcode can be shared', details: { code: 'BARCODE_REQUIRED' } });

    const [row] = await this.sequelize.query(
      `INSERT INTO main.central_data_product_pool (product_pool_code, barcode, product_name, brand_name, company_name, category_name, unit_name, hsn_code, gst_rate, mrp, pack_size, contributed_by_business_id)
       VALUES ((SELECT COALESCE(max(product_pool_code), 0) + 1 FROM main.central_data_product_pool), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (barcode) WHERE barcode IS NOT NULL DO UPDATE SET product_name = EXCLUDED.product_name, mrp = EXCLUDED.mrp, gst_rate = EXCLUDED.gst_rate, updated_at = now()
         WHERE NOT central_data_product_pool.is_verified
       RETURNING *`,
      {
        bind: [item.item_barcode, item.item_name, item.item_brand_name, item.company_name, item.item_category_name, item.item_unit_name, item.item_hsn, item.item_tax_rate, item.item_default_mrp, item.item_size, auth.businessId],
        type: QueryTypes.SELECT,
      },
    );

    return row ?? { barcode: item.item_barcode, message: 'A verified pool entry already exists for this barcode' };
  }
}
