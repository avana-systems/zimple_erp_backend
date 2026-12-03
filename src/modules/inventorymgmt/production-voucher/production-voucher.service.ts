import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { assertDocumentStatus, DocumentStatus, todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty, rate4 } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { ProductionQueryDto, SaveBomDto, SaveProductionVoucherDto } from './production-voucher.dto';
import { ItemBomDetailsModel, ItemBomModel, ProductionVoucherDetailsModel, ProductionVoucherModel } from './production-voucher.model';

/**
 * Bills of materials and production vouchers (SRD 5.24). Posting consumes components (production_out, FEFO lots)
 * and receives the finished goods (production_in) into a lot costed at consumed value + extra cost.
 */
@Injectable()
export class ProductionVoucherService {
  constructor(
    @InjectModel(ItemBomModel) private readonly boms: typeof ItemBomModel,
    @InjectModel(ItemBomDetailsModel) private readonly bomLines: typeof ItemBomDetailsModel,
    @InjectModel(ProductionVoucherModel) private readonly vouchers: typeof ProductionVoucherModel,
    @InjectModel(ProductionVoucherDetailsModel) private readonly lines: typeof ProductionVoucherDetailsModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  // ---------------------------------------------------------------- BOM

  listBoms(businessId: string, finishedItemId?: string) {
    return this.boms.findAll({ where: { business_id: businessId, ...(finishedItemId ? { finished_item_master_id: finishedItemId } : {}) }, order: [['item_bom_code', 'ASC']] });
  }

  async getBom(businessId: string, id: string, transaction?: Transaction) {
    const bom = await this.boms.findOne({ where: { business_id: businessId, id }, transaction });

    if (!bom) throw new NotFoundException({ message: 'BOM not found', details: { code: 'BOM_NOT_FOUND' } });

    const components = await this.bomLines.findAll({ where: { business_id: businessId, item_bom_id: id }, order: [['line_no', 'ASC']], transaction });

    return { ...bom.toJSON(), components };
  }

  async saveBom(auth: BusinessAuthUser, id: string | null, dto: SaveBomDto) {
    const bomId = await this.sequelize.transaction(async (t) => {
      if (dto.components.some((c) => c.component_item_master_id === dto.finished_item_master_id)) {
        throw new BadRequestException({ message: 'An item cannot be its own component', details: { code: 'BOM_INVALID' } });
      }

      const values = { finished_item_master_id: dto.finished_item_master_id, bom_name: dto.bom_name, output_qty: qty(dto.output_qty ?? 1), is_active: dto.is_active ?? true };
      let bom: ItemBomModel;

      if (id) {
        const found = await this.boms.findOne({ where: { business_id: auth.businessId, id }, transaction: t });

        if (!found) throw new NotFoundException({ message: 'BOM not found', details: { code: 'BOM_NOT_FOUND' } });
        bom = await found.update({ ...values, updated_by: auth.actorId }, { transaction: t });
        await this.bomLines.destroy({ where: { business_id: auth.businessId, item_bom_id: id }, transaction: t });
      } else {
        bom = await this.boms.create(
          { ...values, business_id: auth.businessId, item_bom_code: await nextBusinessCode(this.sequelize, t, 'inventorymgmt.item_bom', 'item_bom_code', auth.businessId), created_by: auth.actorId },
          { transaction: t },
        );
      }

      await this.bomLines.bulkCreate(
        dto.components.map((c, i) => ({
          business_id: auth.businessId,
          item_bom_id: bom.id,
          line_no: i + 1,
          component_item_master_id: c.component_item_master_id,
          component_qty: qty(c.component_qty),
          wastage_pct: D(c.wastage_pct ?? 0).toFixed(4),
        })),
        { transaction: t },
      );

      return bom.id;
    });

    return this.getBom(auth.businessId, bomId);
  }

  // ---------------------------------------------------------------- vouchers

  list(businessId: string, q: ProductionQueryDto) {
    const w = new SqlWhere('v.business_id = $1', businessId)
      .add('v.location_master_id = ?', q.location_master_id)
      .add('v.finished_item_master_id = ?', q.finished_item_master_id)
      .add('v.status = ?', q.status);

    return sqlPage(
      this.sequelize,
      `SELECT v.*, im.item_name AS finished_item_name FROM inventorymgmt.production_voucher v
         JOIN inventorymgmt.item_master im ON im.business_id = v.business_id AND im.id = v.finished_item_master_id WHERE ${w.sql}`,
      w.bind,
      'v.voucher_date DESC, v.production_voucher_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const voucher = await this.voucher(businessId, id);
    const components = await this.sequelize.query(
      `SELECT d.*, im.item_name FROM inventorymgmt.production_voucher_details d JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND d.production_voucher_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...voucher.toJSON(), components };
  }

  async create(auth: BusinessAuthUser, dto: SaveProductionVoucherDto) {
    const id = await this.sequelize.transaction(async (t) => {
      const voucherId = await this.save(auth, dto, t);

      if (dto.post) await this.postInTransaction(auth, voucherId, t);

      return voucherId;
    });

    return this.getDetail(auth.businessId, id);
  }

  async post(auth: BusinessAuthUser, id: string) {
    await this.sequelize.transaction((t) => this.postInTransaction(auth, id, t));

    return this.getDetail(auth.businessId, id);
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    await this.sequelize.transaction(async (t) => {
      const v = await this.voucher(auth.businessId, id, t);

      assertDocumentStatus(v, [DocumentStatus.Draft, DocumentStatus.Posted], 'cancel');
      if (v.status === 'posted') {
        await this.posting.reverseDocument({ businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'production_voucher', sourceDocId: id }, t);
      }
      await v.update({ status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId }, { transaction: t });
    });

    return this.getDetail(auth.businessId, id);
  }

  private async save(auth: BusinessAuthUser, dto: SaveProductionVoucherDto, t: Transaction): Promise<string> {
    const location = await this.context.location(auth.businessId, dto.location_master_id, t);
    const date = dto.voucher_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const produced = D(dto.produced_qty);

    if (produced.lte(0)) throw new BadRequestException({ message: 'Produced quantity must be greater than zero', details: { code: 'INVALID_QTY' } });

    let finishedId = dto.finished_item_master_id;
    let components = (dto.components ?? []).map((c) => ({ item_master_id: c.item_master_id, item_child_barcode_id: c.item_child_barcode_id ?? null, item_qty: qty(c.item_qty) }));

    if (dto.item_bom_id) {
      const bom = await this.getBom(auth.businessId, dto.item_bom_id, t);

      if (!bom.is_active) throw new BadRequestException({ message: 'BOM is inactive', details: { code: 'INACTIVE_REFERENCE' } });
      finishedId = bom.finished_item_master_id;
      if (!components.length) {
        const factor = produced.div(bom.output_qty);

        components = bom.components.map((c) => ({
          item_master_id: c.component_item_master_id,
          item_child_barcode_id: null,
          item_qty: qty(D(c.component_qty).times(factor).times(D(100).plus(c.wastage_pct)).div(100)),
        }));
      }
    }

    if (!finishedId) throw new BadRequestException({ message: 'item_bom_id or finished_item_master_id is required', details: { code: 'FINISHED_ITEM_REQUIRED' } });
    if (!components.length) throw new BadRequestException({ message: 'Components are required without a BOM', details: { code: 'NO_LINES' } });

    const voucher = await this.vouchers.create(
      {
        business_id: auth.businessId,
        production_voucher_code: await nextBusinessCode(this.sequelize, t, 'inventorymgmt.production_voucher', 'production_voucher_code', auth.businessId),
        voucher_no: await nextDocNo(this.sequelize, t, 'inventorymgmt.production_voucher', auth.businessId, year.id, 'PV', year.fy_label),
        voucher_date: date,
        location_master_id: location.id,
        financial_year_id: year.id,
        financial_year: year.fy_label,
        item_bom_id: dto.item_bom_id ?? null,
        finished_item_master_id: finishedId,
        produced_qty: qty(produced),
        item_mrp: dto.item_mrp ? money(dto.item_mrp) : null,
        item_sale_rate: dto.item_sale_rate ? money(dto.item_sale_rate) : null,
        batch_no: dto.batch_no ?? null,
        mfg_date: dto.mfg_date ?? date,
        expiry_date: dto.expiry_date ?? null,
        extra_cost: money(dto.extra_cost ?? 0),
        remarks: dto.remarks ?? null,
        status: 'draft',
        created_by: auth.actorId,
      },
      { transaction: t },
    );

    await this.lines.bulkCreate(
      components.map((c, i) => ({ business_id: auth.businessId, production_voucher_id: voucher.id, line_no: i + 1, ...c })),
      { transaction: t },
    );

    return voucher.id;
  }

  private async postInTransaction(auth: BusinessAuthUser, id: string, t: Transaction) {
    const v = await this.voucher(auth.businessId, id, t);

    assertDocumentStatus(v, [DocumentStatus.Draft], 'post');

    const location = await this.context.location(auth.businessId, v.location_master_id, t);

    await this.context.yearFor(auth.businessId, location.legal_entity_master_id, v.voucher_date, t);

    const components = await this.lines.findAll({ where: { business_id: auth.businessId, production_voucher_id: id }, order: [['line_no', 'ASC']], transaction: t });
    const ctx = { businessId: auth.businessId, actorId: auth.actorId, movementDate: v.voucher_date, sourceDocType: 'production_voucher' as const, sourceDocId: id };
    let consumed = new Decimal(0);

    for (const c of components) {
      const picks = c.item_child_barcode_id
        ? [{ item_child_barcode_id: c.item_child_barcode_id, qty: c.item_qty, item_child_purchase_rate: (await this.lotCost(auth.businessId, c.item_child_barcode_id, t)) }]
        : await this.posting.allocate(auth.businessId, location.id, c.item_master_id, c.item_qty, t);
      let value = new Decimal(0);

      await this.posting.post(
        ctx,
        picks.map((p) => {
          value = value.plus(D(p.qty).times(p.item_child_purchase_rate));

          return { location_master_id: location.id, item_master_id: c.item_master_id, item_child_barcode_id: p.item_child_barcode_id, qty: D(p.qty).neg().toString(), movement_type: 'production_out' as const, source_line_id: c.id };
        }),
        t,
      );
      await c.update({ consumed_value: money(value), item_child_barcode_id: picks.length === 1 ? picks[0].item_child_barcode_id : c.item_child_barcode_id }, { transaction: t });
      consumed = consumed.plus(value);
    }

    const unitCost = consumed.plus(v.extra_cost).div(v.produced_qty);
    const result = await this.posting.post(
      ctx,
      [
        {
          location_master_id: location.id,
          item_master_id: v.finished_item_master_id,
          qty: v.produced_qty,
          movement_type: 'production_in',
          source_line_id: id,
          lot: {
            item_child_purchase_rate: rate4(unitCost),
            item_child_mrp: v.item_mrp,
            item_child_sales_rate: v.item_sale_rate,
            batch_no: v.batch_no,
            mfg_date: v.mfg_date,
            expiry_date: v.expiry_date,
          },
        },
      ],
      t,
    );
    const lot = result.movements[0];

    await v.update(
      {
        status: 'posted',
        posted_at: new Date(),
        posted_by: auth.actorId,
        total_component_cost: money(consumed),
        unit_cost: rate4(unitCost),
        item_child_barcode_id: lot?.item_child_barcode_id ?? null,
        item_child_barcode: lot?.item_child_barcode ?? null,
        updated_by: auth.actorId,
      },
      { transaction: t },
    );
  }

  private async lotCost(businessId: string, lotId: string, t: Transaction) {
    const [row] = await this.sequelize.query<{ item_child_purchase_rate: string }>('SELECT item_child_purchase_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2', {
      bind: [businessId, lotId],
      type: QueryTypes.SELECT,
      transaction: t,
    });

    if (!row) throw new BadRequestException({ message: 'Lot not found', details: { code: 'LOT_NOT_FOUND' } });

    return row.item_child_purchase_rate;
  }

  private async voucher(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.vouchers.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Production voucher not found', details: { code: 'PRODUCTION_VOUCHER_NOT_FOUND' } });

    return row;
  }
}
