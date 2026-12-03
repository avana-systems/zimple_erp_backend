import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty } from '../../../common/utils/money.util';
import { SalesBillPendingModel } from './sales-bill-pending.model';
import { HoldBillDto, HeldBillQueryDto } from './sales-bill-pending.dto';

/** Held / parked bills (client SalesBillPending): one row per line, grouped by pending_bill_ref. */
@Injectable()
export class SalesBillPendingService {
  constructor(
    @InjectModel(SalesBillPendingModel) private readonly model: typeof SalesBillPendingModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: HeldBillQueryDto) {
    return this.sequelize.query(
      `SELECT pending_bill_ref, max(pending_bill_name) AS pending_bill_name, location_master_id, max(counter_master_id::text)::uuid AS counter_master_id,
              max(customer_master_id::text)::uuid AS customer_master_id, count(*)::int AS line_count, sum(item_row_total) AS total, min(created_at) AS held_at
         FROM salesmgmt.sales_bill_pending
        WHERE business_id = $1 AND ($2::uuid IS NULL OR location_master_id = $2) AND ($3::uuid IS NULL OR counter_master_id = $3)
        GROUP BY pending_bill_ref, location_master_id ORDER BY held_at`,
      { bind: [businessId, q.location_master_id ?? null, q.counter_master_id ?? null], type: QueryTypes.SELECT },
    );
  }

  async get(businessId: string, ref: string) {
    const lines = await this.model.findAll({ where: { business_id: businessId, pending_bill_ref: ref }, order: [['line_no', 'ASC']] });

    if (!lines.length) throw new NotFoundException({ message: 'Held bill not found', details: { code: 'HELD_BILL_NOT_FOUND' } });

    return { pending_bill_ref: ref, pending_bill_name: lines[0].pending_bill_name, customer_master_id: lines[0].customer_master_id, lines };
  }

  /** Saves (or replaces) a held bill under `ref`. */
  async hold(auth: BusinessAuthUser, ref: string, dto: HoldBillDto) {
    await this.sequelize.transaction(async (transaction) => {
      await this.model.destroy({ where: { business_id: auth.businessId, pending_bill_ref: ref }, transaction });

      const rows = [];

      for (const [i, line] of dto.lines.entries()) {
        const [item] = await this.sequelize.query<{ item_name: string; item_default_sales_rate: string | null; item_default_mrp: string | null; item_tax_rate: string }>(
          `SELECT im.item_name, im.item_default_sales_rate, im.item_default_mrp, t.item_tax_rate FROM inventorymgmt.item_master im
             JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id WHERE im.business_id = $1 AND im.id = $2`,
          { bind: [auth.businessId, line.item_master_id], type: QueryTypes.SELECT, transaction },
        );

        if (!item) throw new NotFoundException({ message: `Line ${i + 1}: item not found`, details: { code: 'ITEM_NOT_FOUND' } });

        const [lot] = line.item_child_barcode_id
          ? await this.sequelize.query<{ item_child_barcode: string; item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null }>(
              'SELECT item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
              { bind: [auth.businessId, line.item_child_barcode_id], type: QueryTypes.SELECT, transaction },
            )
          : [null];
        const rate = line.item_sale_rate ?? lot?.item_child_sales_rate ?? item.item_default_sales_rate ?? '0';
        const gross = D(rate).times(line.item_qty);

        rows.push({
          business_id: auth.businessId,
          pending_bill_ref: ref,
          pending_bill_name: dto.pending_bill_name ?? null,
          location_master_id: dto.location_master_id,
          counter_master_id: dto.counter_master_id ?? null,
          customer_master_id: dto.customer_master_id ?? null,
          line_no: i + 1,
          item_master_id: line.item_master_id,
          item_barcode: line.item_barcode ?? null,
          item_child_barcode_id: line.item_child_barcode_id ?? null,
          item_child_barcode: lot?.item_child_barcode ?? null,
          item_name: item.item_name,
          item_mrp: lot?.item_child_mrp ?? item.item_default_mrp,
          item_pur_rate: lot?.item_child_purchase_rate ?? null,
          item_sale_rate: money(rate),
          item_qty: qty(line.item_qty),
          item_discount_pct: line.item_discount_pct ?? '0',
          item_gst: item.item_tax_rate,
          item_row_total: money(gross.minus(gross.times(line.item_discount_pct ?? 0).div(100))),
          employee_master_id: auth.employeeId,
          created_by: auth.actorId,
        });
      }

      await this.model.bulkCreate(rows, { transaction });
    });

    return this.get(auth.businessId, ref);
  }

  async remove(auth: BusinessAuthUser, ref: string) {
    const deleted = await this.model.destroy({ where: { business_id: auth.businessId, pending_bill_ref: ref } });

    if (!deleted) throw new NotFoundException({ message: 'Held bill not found', details: { code: 'HELD_BILL_NOT_FOUND' } });

    return { pending_bill_ref: ref, deleted_lines: deleted };
  }
}
