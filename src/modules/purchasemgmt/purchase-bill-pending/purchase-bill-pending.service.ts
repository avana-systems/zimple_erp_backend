import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, Decimal, money, qty } from '../../../common/utils/money.util';
import { HeldPurchaseBillQueryDto, HoldPurchaseBillDto } from './purchase-bill-pending.dto';
import { PurchaseBillPendingModel } from './purchase-bill-pending.model';

const MAX_HELD_PER_LOCATION = 50;

/** Held purchase bills ("Hold Bill (F6)" / "Recall Held Bills"). The invoice save discards the hold it was recalled from. */
@Injectable()
export class PurchaseBillPendingService {
  constructor(
    @InjectModel(PurchaseBillPendingModel) private readonly model: typeof PurchaseBillPendingModel,
    private readonly sequelize: Sequelize,
  ) {}

  /** Recall list (without payloads) and the badge count. */
  async list(businessId: string, q: HeldPurchaseBillQueryDto) {
    const rows = await this.sequelize.query(
      `SELECT p.pending_bill_ref, p.pending_bill_name, p.location_master_id, l.location_name, p.account_master_id, a.acc_name AS supplier_name,
              p.purchase_invoice_no, p.line_count, p.total_qty, p.approx_total, p.created_at AS held_at, p.updated_at, p.created_by
         FROM purchasemgmt.purchase_bill_pending p
         JOIN mastercreations.location_master l ON l.business_id = p.business_id AND l.id = p.location_master_id
         LEFT JOIN accounts.accounts_master a ON a.business_id = p.business_id AND a.id = p.account_master_id
        WHERE p.business_id = $1 AND ($2::uuid IS NULL OR p.location_master_id = $2) AND ($3::uuid IS NULL OR p.account_master_id = $3)
        ORDER BY p.updated_at DESC`,
      { bind: [businessId, q.location_master_id ?? null, q.account_master_id ?? null], type: QueryTypes.SELECT },
    );

    return { count: rows.length, items: rows };
  }

  async get(businessId: string, ref: string) {
    const row = await this.model.findOne({ where: { business_id: businessId, pending_bill_ref: ref } });

    if (!row) throw new NotFoundException({ message: 'Held bill not found', details: { code: 'HELD_BILL_NOT_FOUND' } });

    return row;
  }

  /** Saves (or replaces) the held bill under `ref`. */
  async hold(auth: BusinessAuthUser, ref: string, dto: HoldPurchaseBillDto) {
    await this.sequelize.transaction(async (transaction) => {
      const [location] = await this.sequelize.query<{ id: string }>('SELECT id FROM mastercreations.location_master WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, dto.location_master_id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (!location) throw new NotFoundException({ message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } });
      if (dto.account_master_id) {
        const [supplier] = await this.sequelize.query<{ id: string }>('SELECT id FROM accounts.accounts_master WHERE business_id = $1 AND id = $2', {
          bind: [auth.businessId, dto.account_master_id],
          type: QueryTypes.SELECT,
          transaction,
        });

        if (!supplier) throw new NotFoundException({ message: 'Supplier not found', details: { code: 'SUPPLIER_NOT_FOUND' } });
      }

      const existing = await this.model.findOne({ where: { business_id: auth.businessId, pending_bill_ref: ref }, transaction, lock: transaction.LOCK.UPDATE });

      if (!existing) {
        const held = await this.model.count({ where: { business_id: auth.businessId, location_master_id: dto.location_master_id }, transaction });

        if (held >= MAX_HELD_PER_LOCATION) {
          throw new ConflictException({ message: `At most ${MAX_HELD_PER_LOCATION} bills can be held at a location`, details: { code: 'TOO_MANY_HELD_BILLS' } });
        }
      }

      const values = {
        pending_bill_name: dto.pending_bill_name ?? null,
        location_master_id: dto.location_master_id,
        account_master_id: dto.account_master_id ?? null,
        purchase_invoice_no: dto.purchase_invoice_no?.trim() || null,
        ...this.summarise(dto.lines),
        payload: { ...(dto.header ?? {}), lines: dto.lines },
        updated_by: auth.actorId,
      };

      if (existing) await existing.update(values, { transaction });
      else await this.model.create({ ...values, business_id: auth.businessId, pending_bill_ref: ref, created_by: auth.actorId }, { transaction });
    });

    return this.get(auth.businessId, ref);
  }

  async remove(auth: BusinessAuthUser, ref: string) {
    const removed = await this.model.destroy({ where: { business_id: auth.businessId, pending_bill_ref: ref } });

    if (!removed) throw new NotFoundException({ message: 'Held bill not found', details: { code: 'HELD_BILL_NOT_FOUND' } });

    return { pending_bill_ref: ref, removed: true };
  }

  /** Called when the recalled bill is saved as an invoice. Missing holds are ignored (already discarded elsewhere). */
  async discard(businessId: string, ref: string, transaction: Transaction) {
    await this.model.destroy({ where: { business_id: businessId, pending_bill_ref: ref }, transaction });
  }

  /** Line count, units and an untaxed total for the recall list. Unparseable numbers count as zero. */
  private summarise(lines: Record<string, unknown>[]) {
    const num = (v: unknown) => {
      try {
        return typeof v === 'string' || typeof v === 'number' ? D(v) : new Decimal(0);
      } catch {
        return new Decimal(0);
      }
    };
    let units = new Decimal(0);
    let total = new Decimal(0);

    for (const line of lines) {
      const billed = num(line.item_child_qty);
      const gross = billed.times(num(line.item_child_purchase_rate));
      const discount = line.discount_pct !== undefined ? gross.times(num(line.discount_pct)).div(100) : num(line.discount_amount);

      units = units.plus(billed).plus(num(line.item_child_free_qty));
      total = total.plus(Decimal.max(0, gross.minus(discount)));
    }

    return { line_count: lines.length, total_qty: qty(units), approx_total: money(total) };
  }
}
