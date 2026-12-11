import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D, Decimal, money, qty as q3, rate4 } from '../../../common/utils/money.util';
import {
  IItemChildBarcode,
  LotAllocation,
  LotSpec,
  NegativeStockPolicy,
  PostedMovement,
  StockMovementInput,
  StockPostingContext,
  StockPostingResult,
  StockWarning,
} from './stock-register.interface';

interface ItemRow {
  item_name: string;
  item_structure: string;
  item_master_code: number;
  item_is_expiry_tracked: boolean;
  item_is_batch_tracked: boolean;
  item_is_serial_tracked: boolean;
  is_stock_tracked: boolean;
}

export interface BundleComponentRow {
  component_item_master_id: string;
  component_qty: string;
  is_stock_tracked: boolean;
}

/** Serial status after an outward movement. */
const SERIAL_OUT_STATUS: Record<string, string> = {
  sale: 'sold',
  delivery_out: 'sold',
  purchase_return: 'returned_to_supplier',
  challan_return: 'returned_to_supplier',
  transfer_out: 'in_transit',
  production_out: 'consumed',
  consumption: 'consumed',
  material_issue: 'consumed',
  wastage: 'written_off',
  theft: 'written_off',
  adjustment_out: 'written_off',
  stock_take_out: 'written_off',
  quarantine_out: 'quarantined',
};
/** Inward movements that bring back a unit we already know (keep its original source). */
const SERIAL_RETURNING = new Set(['transfer_in', 'quarantine_in', 'sales_return']);

interface ApplyArgs {
  ctx: StockPostingContext;
  locationId: string;
  lot: Pick<IItemChildBarcode, 'id' | 'item_master_id' | 'item_child_purchase_rate' | 'item_child_mrp' | 'item_child_sales_rate'>;
  qty: string;
  movementType: string;
  sourceLineId: string | null;
  reversesId: string | null;
  transaction: Transaction;
  warnings: StockWarning[];
}

/**
 * The only writer of item_child_barcode, stock_register and stock_ledger.
 *
 * Every movement, in one transaction:
 *   1. resolves the lot (existing id, or find-or-create from the lot spec with a generated child barcode),
 *   2. locks the lot's register row at the location (SELECT … FOR UPDATE),
 *   3. applies the negative-stock policy (location override, else business),
 *   4. updates the register and appends a ledger row carrying the running balance.
 * Cancelling a document never edits ledger rows; it appends reversal rows.
 */
@Injectable()
export class StockPostingService {
  constructor(private readonly sequelize: Sequelize) {}

  async post(ctx: StockPostingContext, inputs: StockMovementInput[], transaction: Transaction): Promise<StockPostingResult> {
    const warnings: StockWarning[] = [];
    const movements: PostedMovement[] = [];

    for (const input of inputs) {
      if (D(input.qty).isZero()) continue;

      const item = await this.item(ctx.businessId, input.item_master_id, transaction);

      if (!item.is_stock_tracked) {
        movements.push({ source_line_id: input.source_line_id ?? null, item_master_id: input.item_master_id, item_child_barcode_id: null, item_child_barcode: null, qty: q3(input.qty), balance_qty: null });
        continue;
      }

      const lot = input.item_child_barcode_id
        ? await this.lotById(ctx.businessId, input.item_child_barcode_id, input.item_master_id, transaction)
        : await this.findOrCreateLot(ctx, input.item_master_id, item, this.requireLotSpec(input), transaction);

      const balance = await this.apply({
        ctx,
        locationId: input.location_master_id,
        lot,
        qty: input.qty,
        movementType: input.movement_type,
        sourceLineId: input.source_line_id ?? null,
        reversesId: null,
        transaction,
        warnings,
      });

      if (item.item_is_serial_tracked || input.serial_numbers?.length) {
        await this.moveSerials(ctx, input, lot.id, item.item_is_serial_tracked, transaction);
      }

      movements.push({
        source_line_id: input.source_line_id ?? null,
        item_master_id: input.item_master_id,
        item_child_barcode_id: lot.id,
        item_child_barcode: lot.item_child_barcode,
        qty: q3(input.qty),
        balance_qty: balance,
      });
    }

    return { movements, warnings };
  }

  /** Appends a reversal row for every not-yet-reversed ledger row of the document. */
  async reverseDocument(ctx: StockPostingContext, transaction: Transaction): Promise<StockPostingResult> {
    const rows = await this.sequelize.query<{
      id: string;
      location_master_id: string;
      item_master_id: string;
      item_child_barcode_id: string;
      item_child_barcode: string;
      qty: string;
      source_line_id: string | null;
      item_child_purchase_rate: string;
      item_child_mrp: string | null;
      item_child_sales_rate: string | null;
    }>(
      `SELECT l.id, l.location_master_id, l.item_master_id, l.item_child_barcode_id, c.item_child_barcode, l.qty, l.source_line_id,
              c.item_child_purchase_rate, c.item_child_mrp, c.item_child_sales_rate
         FROM inventorymgmt.stock_ledger l
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = l.business_id AND c.id = l.item_child_barcode_id
        WHERE l.business_id = $1 AND l.source_doc_type = $2 AND l.source_doc_id = $3 AND l.movement_type <> 'reversal'
          AND NOT EXISTS (SELECT 1 FROM inventorymgmt.stock_ledger r WHERE r.business_id = l.business_id AND r.reverses_id = l.id)
        ORDER BY l.posted_at, l.id`,
      { bind: [ctx.businessId, ctx.sourceDocType, ctx.sourceDocId], type: QueryTypes.SELECT, transaction },
    );

    const warnings: StockWarning[] = [];
    const movements: PostedMovement[] = [];

    for (const row of rows) {
      const qty = D(row.qty).neg().toString();
      const balance = await this.apply({
        ctx,
        locationId: row.location_master_id,
        lot: { ...row, id: row.item_child_barcode_id },
        qty,
        movementType: 'reversal',
        sourceLineId: row.source_line_id,
        reversesId: row.id,
        transaction,
        warnings,
      });

      movements.push({
        source_line_id: row.source_line_id,
        item_master_id: row.item_master_id,
        item_child_barcode_id: row.item_child_barcode_id,
        item_child_barcode: row.item_child_barcode,
        qty: q3(qty),
        balance_qty: balance,
      });
    }

    await this.revertSerials(ctx, transaction);

    return { movements, warnings };
  }

  /**
   * Picks lots for an outward quantity: earliest expiry first, then oldest lot (FEFO / FIFO).
   * A shortfall is put on the last lot picked (or the newest lot) so the negative-stock policy decides at posting.
   */
  async allocate(businessId: string, locationId: string, itemId: string, quantity: string, transaction: Transaction): Promise<LotAllocation[]> {
    const lots = await this.sequelize.query<LotAllocation & { item_qty: string }>(
      `SELECT r.item_child_barcode_id, c.item_child_barcode, r.item_qty, c.item_child_purchase_rate, c.item_child_mrp, c.item_child_sales_rate, c.expiry_date
         FROM inventorymgmt.stock_register r
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = r.business_id AND c.id = r.item_child_barcode_id
        WHERE r.business_id = $1 AND r.location_master_id = $2 AND r.item_master_id = $3 AND r.item_qty > 0
        ORDER BY c.expiry_date NULLS LAST, c.created_at, c.item_child_barcode
        FOR UPDATE OF r`,
      { bind: [businessId, locationId, itemId], type: QueryTypes.SELECT, transaction },
    );
    const picks: LotAllocation[] = [];
    let remaining = D(quantity);

    for (const lot of lots) {
      if (remaining.lte(0)) break;

      const take = Decimal.min(remaining, lot.item_qty);
      const { item_qty: _q, ...rest } = lot;

      picks.push({ ...rest, qty: q3(take) });
      remaining = remaining.minus(take);
    }

    if (remaining.gt(0)) {
      if (picks.length) {
        const last = picks[picks.length - 1];

        last.qty = q3(D(last.qty).plus(remaining));
      } else {
        const [newest] = await this.sequelize.query<LotAllocation>(
          `SELECT id AS item_child_barcode_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate, expiry_date
             FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_master_id = $2 ORDER BY created_at DESC LIMIT 1`,
          { bind: [businessId, itemId], type: QueryTypes.SELECT, transaction },
        );

        if (!newest) {
          throw new ConflictException({ message: 'Item has never been stocked (no lot to sell from)', details: { code: 'NO_STOCK_LOT', item_master_id: itemId } });
        }
        picks.push({ ...newest, qty: q3(remaining) });
      }
    }

    return picks;
  }

  /** Components of a bundle ("Hybrid Item"), with whether each is stock-tracked; null when the item is not a bundle. */
  async bundleComponents(businessId: string, itemId: string, transaction?: Transaction): Promise<BundleComponentRow[] | null> {
    const [item] = await this.sequelize.query<{ item_structure: string }>('SELECT item_structure FROM inventorymgmt.item_master WHERE business_id = $1 AND id = $2', {
      bind: [businessId, itemId],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (item?.item_structure !== 'bundle') return null;

    return this.sequelize.query<BundleComponentRow>(
      `SELECT bc.component_item_master_id, bc.component_qty, it.is_stock_tracked
         FROM inventorymgmt.item_bundle_component bc
         JOIN inventorymgmt.item_master im ON im.business_id = bc.business_id AND im.id = bc.component_item_master_id
         JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
        WHERE bc.business_id = $1 AND bc.bundle_item_master_id = $2 ORDER BY bc.sort_order`,
      { bind: [businessId, itemId], type: QueryTypes.SELECT, transaction },
    );
  }

  /**
   * Outward movements for `qty` bundles sold / dispatched: component_qty × qty of every stock-tracked component,
   * split over its lots FEFO. The rows carry the bundle line as source_line_id, so cancelling the document reverses them.
   */
  async explodeBundleOut(
    businessId: string,
    locationId: string,
    bundleItemId: string,
    quantity: string,
    movementType: 'sale' | 'delivery_out',
    sourceLineId: string,
    transaction: Transaction,
  ): Promise<StockMovementInput[]> {
    const components = await this.bundleComponents(businessId, bundleItemId, transaction);

    if (!components?.length) {
      throw new ConflictException({ message: 'Bundle has no components to take out of stock', details: { code: 'BUNDLE_COMPONENTS_REQUIRED', item_master_id: bundleItemId } });
    }

    const movements: StockMovementInput[] = [];

    for (const c of components.filter((x) => x.is_stock_tracked)) {
      const need = q3(D(quantity).times(c.component_qty));

      for (const pick of await this.allocate(businessId, locationId, c.component_item_master_id, need, transaction)) {
        movements.push({
          location_master_id: locationId,
          item_master_id: c.component_item_master_id,
          item_child_barcode_id: pick.item_child_barcode_id,
          qty: D(pick.qty).neg().toString(),
          movement_type: movementType,
          source_line_id: sourceLineId,
        });
      }
    }

    return movements;
  }

  /**
   * Inward movements for returned bundles: the share (returned / sold) of the component quantities the original
   * line took out goes back into the same lots. Lines whose stock left on another document (e.g. a delivery challan)
   * fall back to each component's newest lot.
   */
  async explodeBundleReturn(
    businessId: string,
    locationId: string,
    bundleItemId: string,
    returnedQty: string,
    original: { docType: string; docId: string; lineId: string; soldQty: string } | null,
    sourceLineId: string,
    transaction: Transaction,
  ): Promise<StockMovementInput[]> {
    const rows = original
      ? await this.sequelize.query<{ item_master_id: string; item_child_barcode_id: string; qty: string }>(
          `SELECT l.item_master_id, l.item_child_barcode_id, l.qty FROM inventorymgmt.stock_ledger l
            WHERE l.business_id = $1 AND l.source_doc_type = $2 AND l.source_doc_id = $3 AND l.source_line_id = $4 AND l.movement_type IN ('sale', 'delivery_out')
              AND NOT EXISTS (SELECT 1 FROM inventorymgmt.stock_ledger r WHERE r.business_id = l.business_id AND r.reverses_id = l.id)
            ORDER BY l.posted_at, l.id`,
          { bind: [businessId, original.docType, original.docId, original.lineId], type: QueryTypes.SELECT, transaction },
        )
      : [];

    if (rows.length && original) {
      const share = D(returnedQty).div(original.soldQty);

      return rows
        .map((r) => ({
          location_master_id: locationId,
          item_master_id: r.item_master_id,
          item_child_barcode_id: r.item_child_barcode_id,
          qty: q3(D(r.qty).neg().times(share)),
          movement_type: 'sales_return' as const,
          source_line_id: sourceLineId,
        }))
        .filter((m) => !D(m.qty).isZero());
    }

    const components = (await this.bundleComponents(businessId, bundleItemId, transaction)) ?? [];
    const movements: StockMovementInput[] = [];

    for (const c of components.filter((x) => x.is_stock_tracked)) {
      const [lot] = await this.sequelize.query<{ id: string }>(
        'SELECT id FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_master_id = $2 ORDER BY created_at DESC LIMIT 1',
        { bind: [businessId, c.component_item_master_id], type: QueryTypes.SELECT, transaction },
      );

      if (!lot) throw new ConflictException({ message: 'A bundle component has never been stocked', details: { code: 'NO_STOCK_LOT', item_master_id: c.component_item_master_id } });
      movements.push({
        location_master_id: locationId,
        item_master_id: c.component_item_master_id,
        item_child_barcode_id: lot.id,
        qty: q3(D(returnedQty).times(c.component_qty)),
        movement_type: 'sales_return',
        source_line_id: sourceLineId,
      });
    }

    return movements;
  }

  /** Current on-hand quantity of a lot at a location (0 when never stocked). */
  async onHand(businessId: string, locationId: string, lotId: string, transaction?: Transaction): Promise<string> {
    const [row] = await this.sequelize.query<{ item_qty: string }>(
      'SELECT item_qty FROM inventorymgmt.stock_register WHERE business_id = $1 AND location_master_id = $2 AND item_child_barcode_id = $3',
      { bind: [businessId, locationId, lotId], type: QueryTypes.SELECT, transaction },
    );

    return q3(row?.item_qty ?? 0);
  }

  private async apply(a: ApplyArgs): Promise<string> {
    const { ctx, lot, transaction } = a;

    await this.sequelize.query(
      `INSERT INTO inventorymgmt.stock_register
         (business_id, location_master_id, item_master_id, item_child_barcode_id, item_qty, item_pur_rate, item_mrp, item_sale_rate)
       VALUES ($1, $2, $3, $4, 0, $5, $6, $7)
       ON CONFLICT DO NOTHING`,
      {
        bind: [ctx.businessId, a.locationId, lot.item_master_id, lot.id, lot.item_child_purchase_rate, lot.item_child_mrp, lot.item_child_sales_rate],
        transaction,
      },
    );

    const [register] = await this.sequelize.query<{ id: string; item_qty: string }>(
      `SELECT id, item_qty FROM inventorymgmt.stock_register
        WHERE business_id = $1 AND location_master_id = $2 AND item_child_barcode_id = $3 FOR UPDATE`,
      { bind: [ctx.businessId, a.locationId, lot.id], type: QueryTypes.SELECT, transaction },
    );

    const balance = D(register.item_qty).plus(a.qty);

    if (D(a.qty).isNegative() && balance.isNegative()) {
      const policy = await this.policy(ctx.businessId, a.locationId, transaction);

      if (policy === 'block' && !ctx.allowNegative) {
        throw new ConflictException({
          message: `Insufficient stock: lot has ${q3(register.item_qty)}, movement needs ${q3(D(a.qty).neg())}`,
          details: { code: 'INSUFFICIENT_STOCK', item_master_id: lot.item_master_id, item_child_barcode_id: lot.id, location_master_id: a.locationId, on_hand: q3(register.item_qty) },
        });
      }
      if (policy === 'warn' || (policy === 'block' && ctx.allowNegative)) {
        a.warnings.push({ code: 'NEGATIVE_STOCK', item_master_id: lot.item_master_id, item_child_barcode_id: lot.id, location_master_id: a.locationId, balance_qty: q3(balance) });
      }
    }

    await this.sequelize.query(
      `UPDATE inventorymgmt.stock_register SET item_qty = $3, last_movement_at = now(), updated_at = now()
        WHERE business_id = $1 AND id = $2`,
      { bind: [ctx.businessId, register.id, q3(balance)], transaction },
    );

    await this.sequelize.query(
      `INSERT INTO inventorymgmt.stock_ledger
         (business_id, movement_date, location_master_id, item_master_id, item_child_barcode_id, qty, unit_cost, value, balance_qty,
          movement_type, source_doc_type, source_doc_id, source_line_id, reverses_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      {
        bind: [
          ctx.businessId,
          ctx.movementDate,
          a.locationId,
          lot.item_master_id,
          lot.id,
          q3(a.qty),
          rate4(lot.item_child_purchase_rate),
          money(D(a.qty).times(lot.item_child_purchase_rate)),
          q3(balance),
          a.movementType,
          ctx.sourceDocType,
          ctx.sourceDocId,
          a.sourceLineId,
          a.reversesId,
          ctx.actorId,
        ],
        transaction,
      },
    );

    return q3(balance);
  }

  /** Item row, locked so lot numbering for the item is serial. */
  private async item(businessId: string, itemId: string, transaction: Transaction): Promise<ItemRow> {
    const [row] = await this.sequelize.query<ItemRow>(
      `SELECT im.item_name, im.item_structure, im.item_master_code, im.item_is_expiry_tracked, im.item_is_batch_tracked, im.item_is_serial_tracked, it.is_stock_tracked
         FROM inventorymgmt.item_master im
         JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
        WHERE im.business_id = $1 AND im.id = $2
        FOR UPDATE OF im`,
      { bind: [businessId, itemId], type: QueryTypes.SELECT, transaction },
    );

    if (!row) throw new BadRequestException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND', item_master_id: itemId } });
    // A bundle never holds stock: purchases, opening stock, transfers etc. must move its components.
    if (row.item_structure === 'bundle') {
      throw new BadRequestException({
        message: `${row.item_name} is a hybrid (bundle) item and holds no stock of its own; move its components instead`,
        details: { code: 'BUNDLE_NOT_STOCKED', item_master_id: itemId },
      });
    }

    return row;
  }

  private async lotById(businessId: string, lotId: string, itemId: string, transaction: Transaction): Promise<IItemChildBarcode> {
    const [lot] = await this.sequelize.query<IItemChildBarcode>(
      'SELECT * FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
      { bind: [businessId, lotId], type: QueryTypes.SELECT, transaction },
    );

    if (!lot || lot.item_master_id !== itemId) {
      throw new BadRequestException({ message: 'Lot does not belong to the item', details: { code: 'LOT_ITEM_MISMATCH', item_child_barcode_id: lotId } });
    }

    return lot;
  }

  private requireLotSpec(input: StockMovementInput): LotSpec {
    if (!input.lot) {
      throw new BadRequestException({ message: 'item_child_barcode_id or lot rates are required', details: { code: 'LOT_REQUIRED', item_master_id: input.item_master_id } });
    }

    return input.lot;
  }

  /** Same item + purchase rate + MRP + sale rate + batch + expiry ⇒ same lot (one child barcode). */
  private async findOrCreateLot(ctx: StockPostingContext, itemId: string, item: ItemRow, spec: LotSpec, transaction: Transaction): Promise<IItemChildBarcode> {
    if (item.item_is_expiry_tracked && !spec.expiry_date) {
      throw new BadRequestException({ message: 'Expiry date is required for this item', details: { code: 'EXPIRY_REQUIRED', item_master_id: itemId } });
    }
    if (item.item_is_batch_tracked && !spec.batch_no) {
      throw new BadRequestException({ message: 'Batch number is required for this item', details: { code: 'BATCH_REQUIRED', item_master_id: itemId } });
    }

    const values = [
      rate4(spec.item_child_purchase_rate),
      spec.item_child_mrp ? money(spec.item_child_mrp) : null,
      spec.item_child_sales_rate ? money(spec.item_child_sales_rate) : null,
      spec.batch_no || null,
      spec.expiry_date || null,
      !!spec.is_consignment,
    ];

    const [existing] = await this.sequelize.query<IItemChildBarcode>(
      `SELECT * FROM inventorymgmt.item_child_barcode
        WHERE business_id = $1 AND item_master_id = $2 AND item_child_purchase_rate = $3::numeric
          AND item_child_mrp IS NOT DISTINCT FROM $4::numeric AND item_child_sales_rate IS NOT DISTINCT FROM $5::numeric
          AND batch_no IS NOT DISTINCT FROM $6::varchar AND expiry_date IS NOT DISTINCT FROM $7::date AND is_consignment = $8
        LIMIT 1`,
      { bind: [ctx.businessId, itemId, ...values], type: QueryTypes.SELECT, transaction },
    );

    if (existing) return existing;

    const [{ seq }] = await this.sequelize.query<{ seq: number }>(
      'SELECT COUNT(*)::int + 1 AS seq FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_master_id = $2',
      { bind: [ctx.businessId, itemId], type: QueryTypes.SELECT, transaction },
    );
    const childBarcode = `20${String(item.item_master_code).padStart(6, '0')}${String(seq).padStart(4, '0')}`;

    const [created] = await this.sequelize.query<IItemChildBarcode>(
      `INSERT INTO inventorymgmt.item_child_barcode
         (business_id, item_child_barcode, item_master_id, item_child_purchase_rate, item_child_mrp, item_child_sales_rate,
          batch_no, expiry_date, is_consignment, mfg_date, accounts_master_id, source_doc_type, source_doc_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      {
        bind: [ctx.businessId, childBarcode, itemId, ...values, spec.mfg_date || null, spec.accounts_master_id || null, ctx.sourceDocType, ctx.sourceDocId, ctx.actorId],
        type: QueryTypes.SELECT,
        transaction,
      },
    );

    return created;
  }

  /** Records where each serial-numbered unit goes. */
  private async moveSerials(ctx: StockPostingContext, input: StockMovementInput, lotId: string, required: boolean, transaction: Transaction) {
    const serials = [...new Set((input.serial_numbers ?? []).map((x) => x.trim()).filter(Boolean))];
    const units = D(input.qty).abs();

    if (required && (!units.isInteger() || !units.eq(serials.length))) {
      throw new BadRequestException({
        message: `Serial-tracked item needs ${q3(units)} serial numbers, got ${serials.length}`,
        details: { code: 'SERIALS_REQUIRED', item_master_id: input.item_master_id },
      });
    }

    const bind = (serial: string) => [ctx.businessId, input.item_master_id, serial];

    for (const serial of serials) {
      const [row] = await this.sequelize.query<{ id: string; status: string; location_master_id: string | null }>(
        'SELECT id, status, location_master_id FROM inventorymgmt.item_serial WHERE business_id = $1 AND item_master_id = $2 AND serial_no = $3 FOR UPDATE',
        { bind: bind(serial), type: QueryTypes.SELECT, transaction },
      );
      const fail = (message: string, code: string): never => {
        throw new ConflictException({ message: `Serial ${serial}: ${message}`, details: { code, serial_no: serial } });
      };

      if (D(input.qty).isPositive()) {
        const expected = input.movement_type === 'quarantine_in' ? 'quarantined' : null;

        if (row?.status === 'in_stock') fail('is already in stock', 'SERIAL_IN_STOCK');
        if (expected && row?.status !== expected) fail(`is not ${expected}`, 'SERIAL_STATE');

        if (!row) {
          await this.sequelize.query(
            `INSERT INTO inventorymgmt.item_serial (business_id, item_master_id, item_child_barcode_id, serial_no, location_master_id, status, in_source_doc_type, in_source_doc_id)
             VALUES ($1, $2, $3, $4, $5, 'in_stock', $6, $7)`,
            { bind: [ctx.businessId, input.item_master_id, lotId, serial, input.location_master_id, ctx.sourceDocType, ctx.sourceDocId], transaction },
          );
        } else if (SERIAL_RETURNING.has(input.movement_type)) {
          await this.sequelize.query(
            `UPDATE inventorymgmt.item_serial SET status = 'in_stock', location_master_id = $2, out_source_doc_type = NULL, out_source_doc_id = NULL, updated_at = now()
              WHERE business_id = $1 AND id = $3`,
            { bind: [ctx.businessId, input.location_master_id, row.id], transaction },
          );
        } else {
          await this.sequelize.query(
            `UPDATE inventorymgmt.item_serial SET status = 'in_stock', location_master_id = $2, item_child_barcode_id = $3, in_source_doc_type = $4, in_source_doc_id = $5,
                    out_source_doc_type = NULL, out_source_doc_id = NULL, updated_at = now()
              WHERE business_id = $1 AND id = $6`,
            { bind: [ctx.businessId, input.location_master_id, lotId, ctx.sourceDocType, ctx.sourceDocId, row.id], transaction },
          );
        }
      } else {
        if (!row) fail('is not known', 'SERIAL_UNKNOWN');
        if (row.status !== 'in_stock') fail(`is ${row.status}, not in stock`, 'SERIAL_STATE');
        if (row.location_master_id !== input.location_master_id) fail('is at another location', 'SERIAL_LOCATION');

        await this.sequelize.query(
          `UPDATE inventorymgmt.item_serial SET status = $2, out_source_doc_type = $3, out_source_doc_id = $4, updated_at = now() WHERE business_id = $1 AND id = $5`,
          { bind: [ctx.businessId, SERIAL_OUT_STATUS[input.movement_type] ?? 'written_off', ctx.sourceDocType, ctx.sourceDocId, row.id], transaction },
        );
      }
    }
  }

  /** Undo serial movements of a reversed document. */
  private async revertSerials(ctx: StockPostingContext, transaction: Transaction) {
    await this.sequelize.query(
      `UPDATE inventorymgmt.item_serial SET status = 'in_stock', out_source_doc_type = NULL, out_source_doc_id = NULL, updated_at = now()
        WHERE business_id = $1 AND out_source_doc_type = $2 AND out_source_doc_id = $3`,
      { bind: [ctx.businessId, ctx.sourceDocType, ctx.sourceDocId], transaction },
    );
    await this.sequelize.query(
      `UPDATE inventorymgmt.item_serial SET status = 'reversed', updated_at = now()
        WHERE business_id = $1 AND in_source_doc_type = $2 AND in_source_doc_id = $3 AND status = 'in_stock'`,
      { bind: [ctx.businessId, ctx.sourceDocType, ctx.sourceDocId], transaction },
    );
  }

  private async policy(businessId: string, locationId: string, transaction: Transaction): Promise<NegativeStockPolicy> {
    const [row] = await this.sequelize.query<{ policy: NegativeStockPolicy }>(
      `SELECT COALESCE(l.negative_stock_policy, b.negative_stock_policy) AS policy
         FROM mastercreations.location_master l
         JOIN mastercreations.business_master b ON b.id = l.business_id
        WHERE l.business_id = $1 AND l.id = $2`,
      { bind: [businessId, locationId], type: QueryTypes.SELECT, transaction },
    );

    return row?.policy ?? 'block';
  }
}
