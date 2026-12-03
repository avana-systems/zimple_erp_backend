import { BadRequestException, Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { D } from '../../../common/utils/money.util';
import { ItemMasterService } from '../item-master/item-master.service';
import { BulkEditDto, BulkImportDto, BulkItemRowDto } from './item-bulk.dto';

interface ResolvedRow {
  row: number;
  ok: boolean;
  errors: string[];
  item?: Record<string, unknown>;
}

/** Bulk product import and bulk edit (SRD 5.09-5.10). Masters are matched by name; missing ones can be created. */
@Injectable()
export class ItemBulkService {
  constructor(
    private readonly items: ItemMasterService,
    private readonly sequelize: Sequelize,
  ) {}

  async import(auth: BusinessAuthUser, dto: BulkImportDto) {
    const create = dto.create_missing_masters ?? true;
    const results: (ResolvedRow & { item_master_id?: string })[] = [];

    for (const [i, row] of dto.rows.entries()) {
      const resolved = await this.sequelize.transaction(async (t) => {
        // A dry run never creates masters, so nothing is written; masters it would create are not errors.
        return this.resolve(auth, row, i + 1, create, !!dto.dry_run, t);
      }).catch((error: Error) => ({ row: i + 1, ok: false, errors: [error.message] }) as ResolvedRow);

      if (!resolved.ok || dto.dry_run) {
        results.push(resolved);
        continue;
      }
      try {
        const created = await this.items.create(auth, resolved.item as never);

        results.push({ row: i + 1, ok: true, errors: [], item_master_id: created.id as string });
      } catch (error) {
        const e = error as { message?: string; response?: { message?: string } };

        results.push({ row: i + 1, ok: false, errors: [e.response?.message ?? e.message ?? 'failed'] });
      }
    }

    return {
      dry_run: !!dto.dry_run,
      total: results.length,
      imported: dto.dry_run ? 0 : results.filter((r) => r.ok).length,
      valid: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results: results.map(({ item: _item, ...r }) => r),
    };
  }

  async edit(auth: BusinessAuthUser, dto: BulkEditDto) {
    const c = dto.changes;
    const sets: string[] = [];
    const bind: unknown[] = [auth.businessId, dto.item_master_ids, auth.actorId];
    const push = (sql: string, value: unknown) => {
      bind.push(value);
      sets.push(sql.replace('?', `$${bind.length}`));
    };

    for (const key of ['item_category_id', 'item_group_id', 'item_brand_id', 'item_tax_master_id', 'item_hsn_id', 'item_shelf', 'is_active'] as const) {
      if (c[key] !== undefined) push(`${key} = ?`, c[key]);
    }
    if (c.sales_rate_change_pct) push('item_default_sales_rate = round(item_default_sales_rate * (100 + ?::numeric) / 100, 2)', c.sales_rate_change_pct);
    if (c.mrp_change_pct) push('item_default_mrp = round(item_default_mrp * (100 + ?::numeric) / 100, 2)', c.mrp_change_pct);
    if (!sets.length) throw new BadRequestException({ message: 'No changes given', details: { code: 'NO_CHANGES' } });

    const [rows] = await this.sequelize.query(
      `UPDATE inventorymgmt.item_master SET ${sets.join(', ')}, updated_by = $3, updated_at = now(), version = version + 1
        WHERE business_id = $1 AND id = ANY($2::uuid[]) RETURNING id`,
      { bind },
    );

    return { updated: (rows as unknown[]).length };
  }

  private async resolve(auth: BusinessAuthUser, row: BulkItemRowDto, n: number, create: boolean, dryRun: boolean, t: Transaction): Promise<ResolvedRow> {
    const errors: string[] = [];
    const biz = auth.businessId;
    const one = async (sql: string, bind: unknown[]) => (await this.sequelize.query<{ id: string }>(sql, { bind, type: QueryTypes.SELECT, transaction: t }))[0]?.id ?? null;

    const unit = await one(
      `SELECT id FROM inventorymgmt.item_unit WHERE business_id = $1 AND (upper(item_unit_name) = upper($2) OR upper(item_unit_uqc_code) = upper($2)) LIMIT 1`,
      [biz, row.unit ?? 'NOS'],
    );
    const type = row.item_type
      ? await one('SELECT id FROM inventorymgmt.item_type WHERE business_id = $1 AND (upper(item_type_symbol) = upper($2) OR upper(item_type_name) = upper($2)) LIMIT 1', [biz, row.item_type])
      : await one('SELECT id FROM inventorymgmt.item_type WHERE business_id = $1 AND is_stock_tracked ORDER BY item_type_code LIMIT 1', [biz]);
    const tax = await one('SELECT id FROM inventorymgmt.item_tax_master WHERE business_id = $1 AND item_tax_rate = $2::numeric AND is_active ORDER BY item_tax_master_code LIMIT 1', [biz, row.gst_rate]);

    if (!unit) errors.push(`unknown unit "${row.unit ?? 'NOS'}"`);
    if (!type) errors.push(`unknown item type "${row.item_type ?? ''}"`);
    if (!tax) errors.push(`no active GST slab of ${D(row.gst_rate).toFixed(2)}%`);

    const master = async (table: string, codeCol: string, nameCol: string, name: string | undefined, extra: Record<string, unknown> = {}) => {
      if (!name) return null;

      const found = await one(`SELECT id FROM inventorymgmt.${table} WHERE business_id = $1 AND lower(${nameCol}) = lower($2) LIMIT 1`, [biz, name]);

      if (found || !create) {
        if (!found) errors.push(`unknown ${table.replace('item_', '').replace('_', ' ')} "${name}"`);

        return found;
      }
      // A dry run reports the row as valid: the real import would create this master.
      if (dryRun) return null;

      const cols = [codeCol, nameCol, ...Object.keys(extra)];
      const [created] = await this.sequelize.query<{ id: string }>(
        `INSERT INTO inventorymgmt.${table} (business_id, created_by, ${cols.join(', ')}) VALUES ($1, $2, ${cols.map((_, i) => `$${i + 3}`).join(', ')}) RETURNING id`,
        {
          bind: [biz, auth.actorId, await nextBusinessCode(this.sequelize, t, `inventorymgmt.${table}`, codeCol, biz), name, ...Object.values(extra)],
          type: QueryTypes.SELECT,
          transaction: t,
        },
      );

      return created.id;
    };

    const category = await master('item_category', 'item_category_code', 'item_category_name', row.category);
    const group = row.group && category ? await master('item_group', 'item_group_code', 'item_group_name', row.group, { item_category_id: category }) : null;
    const brand = await master('item_brand', 'item_brand_code', 'item_brand_name', row.brand);
    const hsn = row.hsn ? await master('item_hsn', 'item_hsn_code', 'item_hsn', row.hsn, { item_tax_master_id: tax }) : null;

    if (row.group && !row.category) errors.push('group needs a category');
    if (row.barcode && (await one('SELECT id FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode = $2', [biz, row.barcode]))) errors.push(`barcode ${row.barcode} already exists`);
    if (row.product_code && (await one('SELECT id FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = $2', [biz, row.product_code]))) {
      errors.push(`product code ${row.product_code} already exists`);
    }

    return {
      row: n,
      ok: errors.length === 0,
      errors,
      item: {
        item_name: row.item_name,
        item_unit_id: unit,
        item_type_id: type,
        item_tax_master_id: tax,
        item_category_id: category ?? undefined,
        item_group_id: group ?? undefined,
        item_brand_id: brand ?? undefined,
        item_hsn_id: hsn ?? undefined,
        item_master_product_code: row.product_code,
        item_default_mrp: row.mrp,
        item_default_sales_rate: row.sale_rate,
        barcodes: row.barcode ? [row.barcode] : undefined,
      },
    };
  }
}
