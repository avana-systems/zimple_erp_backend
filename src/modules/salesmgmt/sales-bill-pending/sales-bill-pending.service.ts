import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, money, qty } from '../../../common/utils/money.util';
import { SalesBillPendingModel } from './sales-bill-pending.model';
import { HoldBillDto, HeldBillQueryDto } from './sales-bill-pending.dto';
import { HeldBillHeader } from './sales-bill-pending.interface';

const HEADER_FIELDS = [
  'coupon_code',
  'other_discounts',
  'other_charges',
  'customer_name',
  'customer_phone',
  'customer_gstin',
  'billing_address',
  'shipping_address',
  'sales_type_id',
  'sales_agent_master_id',
  'apply_schemes',
  'comments',
] as const satisfies readonly (keyof HeldBillHeader)[];

/** Held / parked bills (client SalesBillPending): one row per line, grouped by pending_bill_ref. */
@Injectable()
export class SalesBillPendingService {
  constructor(
    @InjectModel(SalesBillPendingModel) private readonly model: typeof SalesBillPendingModel,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: HeldBillQueryDto) {
    return this.sequelize.query(
      `SELECT p.*, c.customer_name AS customer_master_name, c.customer_phone AS customer_master_phone
         FROM (SELECT business_id, pending_bill_ref, max(pending_bill_name) AS pending_bill_name, location_master_id, max(counter_master_id::text)::uuid AS counter_master_id,
                      max(customer_master_id::text)::uuid AS customer_master_id, count(*)::int AS line_count, sum(item_qty) AS unit_count, sum(item_row_total) AS total,
                      min(created_at) AS held_at, max(employee_master_id::text)::uuid AS employee_master_id,
                      (array_agg(pending_bill_header ORDER BY line_no))[1] AS pending_bill_header
                 FROM salesmgmt.sales_bill_pending
                WHERE business_id = $1 AND ($2::uuid IS NULL OR location_master_id = $2) AND ($3::uuid IS NULL OR counter_master_id = $3)
                GROUP BY business_id, pending_bill_ref, location_master_id) p
         LEFT JOIN customermgmt.customer_master c ON c.business_id = p.business_id AND c.id = p.customer_master_id
        ORDER BY p.held_at`,
      { bind: [businessId, q.location_master_id ?? null, q.counter_master_id ?? null], type: QueryTypes.SELECT },
    );
  }

  async get(businessId: string, ref: string) {
    const lines = await this.model.findAll({ where: { business_id: businessId, pending_bill_ref: ref }, order: [['line_no', 'ASC']] });

    if (!lines.length) throw new NotFoundException({ message: 'Held bill not found', details: { code: 'HELD_BILL_NOT_FOUND' } });

    const head = lines[0];
    const header: HeldBillHeader = head.pending_bill_header ?? {};

    return {
      pending_bill_ref: ref,
      pending_bill_name: head.pending_bill_name,
      location_master_id: head.location_master_id,
      counter_master_id: head.counter_master_id,
      customer_master_id: head.customer_master_id,
      ...header,
      lines,
      /**
       * "Recall Held Bill": the cart as a POS bill body; send it to POST /pos/bills/preview, then POST /sales-registers
       * (pending_bill_ref closes the hold on save). Rates are as held; lots are re-checked when it is priced.
       */
      bill: {
        location_master_id: head.location_master_id,
        ...(head.counter_master_id ? { counter_master_id: head.counter_master_id } : {}),
        ...(head.customer_master_id ? { customer_master_id: head.customer_master_id } : {}),
        ...header,
        pending_bill_ref: ref,
        lines: lines.map((l) => ({
          item_master_id: l.item_master_id,
          ...(l.item_child_barcode_id ? { item_child_barcode_id: l.item_child_barcode_id } : {}),
          item_qty: l.item_qty,
          ...(l.item_sale_rate !== null ? { item_sale_rate: l.item_sale_rate } : {}),
          ...(l.item_discount_amount !== null && D(l.item_discount_amount).gt(0)
            ? { discount_amount: l.item_discount_amount }
            : D(l.item_discount_pct ?? 0).gt(0)
              ? { discount_pct: l.item_discount_pct }
              : {}),
          ...(l.item_tax_master_id ? { item_tax_master_id: l.item_tax_master_id } : {}),
          ...(l.item_serial_numbers?.length ? { serial_numbers: l.item_serial_numbers } : {}),
        })),
      },
    };
  }

  /** Saves (or replaces) a held bill under `ref`. */
  async hold(auth: BusinessAuthUser, ref: string, dto: HoldBillDto) {
    const header: HeldBillHeader = {};

    for (const f of HEADER_FIELDS) if (dto[f] !== undefined) Object.assign(header, { [f]: dto[f] });

    await this.sequelize.transaction(async (transaction) => {
      const [location] = await this.sequelize.query<{ id: string }>('SELECT id FROM mastercreations.location_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.location_master_id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (!location) throw new BadRequestException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });

      await this.model.destroy({ where: { business_id: auth.businessId, pending_bill_ref: ref }, transaction });

      const rows = [];

      for (const [i, line] of dto.lines.entries()) {
        const [item] = await this.sequelize.query<{ item_name: string; item_default_sales_rate: string | null; item_default_mrp: string | null; item_tax_rate: string | null }>(
          `SELECT im.item_name, im.item_default_sales_rate, im.item_default_mrp, t.item_tax_rate FROM inventorymgmt.item_master im
             LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = COALESCE($3::uuid, im.item_tax_master_id)
            WHERE im.business_id = $1 AND im.id = $2`,
          { bind: [auth.businessId, line.item_master_id, line.item_tax_master_id ?? null], type: QueryTypes.SELECT, transaction },
        );

        if (!item) throw new NotFoundException({ message: `Line ${i + 1}: item not found`, details: { code: 'ITEM_NOT_FOUND' } });

        const [lot] = line.item_child_barcode_id
          ? await this.sequelize.query<{ item_child_barcode: string; item_child_purchase_rate: string; item_child_mrp: string | null; item_child_sales_rate: string | null }>(
              'SELECT item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
              { bind: [auth.businessId, line.item_child_barcode_id], type: QueryTypes.SELECT, transaction },
            )
          : [null];
        // Price for the held total only: no lot picked and no item default → the FEFO lot in stock here (as a scan would).
        const [fefo] =
          line.item_sale_rate ?? lot?.item_child_sales_rate ?? item.item_default_sales_rate
            ? [null]
            : await this.sequelize.query<{ item_child_sales_rate: string | null; item_child_mrp: string | null }>(
                `SELECT c.item_child_sales_rate, c.item_child_mrp FROM inventorymgmt.stock_register r
                   JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
                  WHERE r.business_id = $1 AND r.item_master_id = $2 AND r.location_master_id = $3 AND r.item_qty > 0 AND c.item_child_sales_rate IS NOT NULL
                  ORDER BY c.expiry_date NULLS LAST, c.created_at LIMIT 1`,
                { bind: [auth.businessId, line.item_master_id, dto.location_master_id], type: QueryTypes.SELECT, transaction },
              );
        const rate = line.item_sale_rate ?? lot?.item_child_sales_rate ?? item.item_default_sales_rate ?? fefo?.item_child_sales_rate ?? '0';
        const gross = D(rate).times(line.item_qty);
        const lineDiscount = line.item_discount_amount ? D(line.item_discount_amount) : gross.times(line.item_discount_pct ?? 0).div(100);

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
          item_mrp: lot?.item_child_mrp ?? item.item_default_mrp ?? fefo?.item_child_mrp ?? null,
          item_pur_rate: lot?.item_child_purchase_rate ?? null,
          // Only a rate the cashier typed: recall sends it as an override, so a looked-up rate must not be frozen here
          // (recall re-prices from the lots, like a fresh scan). item_row_total carries the price as held.
          item_sale_rate: line.item_sale_rate ? money(line.item_sale_rate) : null,
          item_qty: qty(line.item_qty),
          item_discount_pct: line.item_discount_pct ?? '0',
          item_gst: item.item_tax_rate,
          item_row_total: money(gross.minus(lineDiscount)),
          item_discount_amount: line.item_discount_amount ? money(line.item_discount_amount) : null,
          item_tax_master_id: line.item_tax_master_id ?? null,
          item_serial_numbers: line.serial_numbers?.length ? line.serial_numbers : null,
          pending_bill_header: header,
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
