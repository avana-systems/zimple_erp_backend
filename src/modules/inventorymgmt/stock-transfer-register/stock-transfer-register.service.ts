import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, Decimal, money, qty, rate4 } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { StockPostingService } from '../stock-register/stock-posting.service';
import { StockMovementInput } from '../stock-register/stock-register.interface';
import { DispatchTransferDto, ReceiveTransferDto, SaveStockTransferDto, StockTransferQueryDto } from './stock-transfer-register.dto';
import { StockTransferRegisterDetailsModel, StockTransferRegisterModel } from './stock-transfer-register.model';

/**
 * Stock transfers (SRD 5.19-5.21): draft → dispatched (lots picked, transfer_out at the source; goods in transit)
 * → received (transfer_in at the destination into the same lots; shortages recorded). Cancelling a dispatched
 * transfer returns the stock to the source; a received transfer is undone with a transfer back.
 */
@Injectable()
export class StockTransferRegisterService {
  constructor(
    @InjectModel(StockTransferRegisterModel) private readonly headers: typeof StockTransferRegisterModel,
    @InjectModel(StockTransferRegisterDetailsModel) private readonly lines: typeof StockTransferRegisterDetailsModel,
    private readonly context: PostingContextService,
    private readonly posting: StockPostingService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: StockTransferQueryDto) {
    const w = new SqlWhere('h.business_id = $1', businessId)
      .add('h.from_location_master_id = ?', q.from_location_master_id)
      .add('h.to_location_master_id = ?', q.to_location_master_id)
      .add('h.status = ?', q.status)
      .add('h.transfer_date >= ?::date', q.from)
      .add('h.transfer_date <= ?::date', q.to);

    return sqlPage(
      this.sequelize,
      `SELECT h.*, f.location_name AS from_location_name, t.location_name AS to_location_name
         FROM inventorymgmt.stock_transfer_register h
         JOIN mastercreations.location_master f ON f.business_id = h.business_id AND f.id = h.from_location_master_id
         JOIN mastercreations.location_master t ON t.business_id = h.business_id AND t.id = h.to_location_master_id
        WHERE ${w.sql}`,
      w.bind,
      'h.transfer_date DESC, h.stock_transfer_register_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const lines = await this.sequelize.query(
      `SELECT d.*, im.item_name FROM inventorymgmt.stock_transfer_register_details d JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND d.stock_transfer_register_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...header.toJSON(), lines };
  }

  async create(auth: BusinessAuthUser, dto: SaveStockTransferDto) {
    const id = await this.sequelize.transaction((t) => this.save(auth, null, dto, t));

    return this.getDetail(auth.businessId, id);
  }

  async replace(auth: BusinessAuthUser, id: string, dto: SaveStockTransferDto) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['draft'], 'edit');
      await this.save(auth, header, dto, t);
    });

    return this.getDetail(auth.businessId, id);
  }

  async dispatch(auth: BusinessAuthUser, id: string, dto: DispatchTransferDto) {
    const warnings = await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['draft'], 'dispatch');

      const from = await this.context.location(auth.businessId, header.from_location_master_id, t);

      await this.context.yearFor(auth.businessId, from.legal_entity_master_id, header.transfer_date, t);

      // Pick lots for lines without one; one detail row per lot.
      const drafts = await this.lines.findAll({ where: { business_id: auth.businessId, stock_transfer_register_id: id }, order: [['line_no', 'ASC']], transaction: t });
      const picked: { item_master_id: string; item_child_barcode_id: string; item_child_barcode: string; qty: string; unit_cost: string; serials: string[] }[] = [];

      for (const line of drafts) {
        const serials = dto.serials?.[String(line.line_no)] ?? [];

        if (line.item_child_barcode_id) {
          const [lot] = await this.sequelize.query<{ item_child_barcode: string; item_child_purchase_rate: string }>(
            'SELECT item_child_barcode, item_child_purchase_rate FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND id = $2',
            { bind: [auth.businessId, line.item_child_barcode_id], type: QueryTypes.SELECT, transaction: t },
          );

          picked.push({ item_master_id: line.item_master_id, item_child_barcode_id: line.item_child_barcode_id, item_child_barcode: lot.item_child_barcode, qty: line.item_qty, unit_cost: lot.item_child_purchase_rate, serials });
        } else {
          for (const p of await this.posting.allocate(auth.businessId, from.id, line.item_master_id, line.item_qty, t)) {
            picked.push({ item_master_id: line.item_master_id, item_child_barcode_id: p.item_child_barcode_id, item_child_barcode: p.item_child_barcode, qty: p.qty, unit_cost: p.item_child_purchase_rate, serials: serials.splice(0, Number(D(p.qty).toFixed(0))) });
          }
        }
      }

      await this.lines.destroy({ where: { business_id: auth.businessId, stock_transfer_register_id: id }, transaction: t });

      const rows = await this.lines.bulkCreate(
        picked.map((p, i) => ({
          business_id: auth.businessId,
          stock_transfer_register_id: id,
          line_no: i + 1,
          item_master_id: p.item_master_id,
          item_child_barcode_id: p.item_child_barcode_id,
          item_child_barcode: p.item_child_barcode,
          item_qty: qty(p.qty),
          unit_cost: rate4(p.unit_cost),
        })),
        { transaction: t },
      );
      const result = await this.posting.post(
        { businessId: auth.businessId, actorId: auth.actorId, movementDate: header.transfer_date, sourceDocType: 'stock_transfer', sourceDocId: id },
        rows.map((r, i): StockMovementInput => ({
          location_master_id: from.id,
          item_master_id: r.item_master_id,
          item_child_barcode_id: r.item_child_barcode_id,
          qty: D(r.item_qty).neg().toString(),
          movement_type: 'transfer_out',
          source_line_id: r.id,
          serial_numbers: picked[i].serials,
        })),
        t,
      );
      const total = picked.reduce((acc, p) => acc.plus(D(p.qty).times(p.unit_cost)), new Decimal(0));

      await header.update({ status: 'dispatched', dispatched_at: new Date(), dispatched_by: auth.actorId, total_value: money(total), updated_by: auth.actorId }, { transaction: t });

      return result.warnings;
    });

    return { ...(await this.getDetail(auth.businessId, id)), warnings };
  }

  async receive(auth: BusinessAuthUser, id: string, dto: ReceiveTransferDto) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['dispatched'], 'receive');

      const to = await this.context.location(auth.businessId, header.to_location_master_id, t);
      const date = dto.received_date ?? todayIst();

      if (date < header.transfer_date) throw new BadRequestException({ message: 'Received date is before the transfer date', details: { code: 'INVALID_DATE' } });
      await this.context.yearFor(auth.businessId, to.legal_entity_master_id, date, t);

      const rows = await this.lines.findAll({ where: { business_id: auth.businessId, stock_transfer_register_id: id }, order: [['line_no', 'ASC']], transaction: t });
      const given = new Map((dto.lines ?? []).map((l) => [l.line_id, l.received_qty]));
      const movements: StockMovementInput[] = [];

      for (const line of rows) {
        const received = D(given.get(line.id) ?? line.item_qty);

        if (received.isNegative() || received.gt(line.item_qty)) {
          throw new BadRequestException({ message: `Line ${line.line_no}: received quantity must be between 0 and ${line.item_qty}`, details: { code: 'INVALID_QTY', line_id: line.id } });
        }

        // Serial numbers that left the source on this transfer and are now in transit.
        const serials = await this.sequelize.query<{ serial_no: string }>(
          `SELECT serial_no FROM inventorymgmt.item_serial WHERE business_id = $1 AND item_child_barcode_id = $2 AND out_source_doc_type = 'stock_transfer' AND out_source_doc_id = $3 AND status = 'in_transit'
            ORDER BY serial_no LIMIT $4`,
          { bind: [auth.businessId, line.item_child_barcode_id, id, Number(received.toFixed(0))], type: QueryTypes.SELECT, transaction: t },
        );

        await line.update({ received_qty: qty(received), shortage_qty: qty(D(line.item_qty).minus(received)) }, { transaction: t });
        if (received.gt(0)) {
          movements.push({
            location_master_id: to.id,
            item_master_id: line.item_master_id,
            item_child_barcode_id: line.item_child_barcode_id,
            qty: received.toString(),
            movement_type: 'transfer_in',
            source_line_id: line.id,
            serial_numbers: serials.map((s) => s.serial_no),
          });
        }
      }

      await this.posting.post({ businessId: auth.businessId, actorId: auth.actorId, movementDate: date, sourceDocType: 'stock_transfer', sourceDocId: id }, movements, t);
      await header.update(
        { status: 'received', received_at: new Date(), received_by: auth.actorId, received_date: date, receipt_remarks: dto.receipt_remarks ?? null, updated_by: auth.actorId },
        { transaction: t },
      );
    });

    return this.getDetail(auth.businessId, id);
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['draft', 'dispatched'], 'cancel');

      if (header.status === 'dispatched') {
        await this.posting.reverseDocument(
          { businessId: auth.businessId, actorId: auth.actorId, movementDate: todayIst(), sourceDocType: 'stock_transfer', sourceDocId: id },
          t,
        );
      }

      await header.update({ status: 'cancelled', cancelled_at: new Date(), cancelled_by: auth.actorId, cancel_reason: dto.cancel_reason, updated_by: auth.actorId }, { transaction: t });
    });

    return this.getDetail(auth.businessId, id);
  }

  private async save(auth: BusinessAuthUser, existing: StockTransferRegisterModel | null, dto: SaveStockTransferDto, t: Transaction): Promise<string> {
    if (dto.from_location_master_id === dto.to_location_master_id) throw new BadRequestException({ message: 'Source and destination must differ', details: { code: 'SAME_LOCATION' } });

    const from = await this.context.location(auth.businessId, dto.from_location_master_id, t);

    await this.context.location(auth.businessId, dto.to_location_master_id, t);

    const date = dto.transfer_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, from.legal_entity_master_id, date, t);
    const values = {
      from_location_master_id: dto.from_location_master_id,
      to_location_master_id: dto.to_location_master_id,
      transfer_date: date,
      financial_year_id: year.id,
      financial_year: year.fy_label,
      remarks: dto.remarks ?? null,
    };
    let header: StockTransferRegisterModel;

    if (existing) {
      header = await existing.update({ ...values, updated_by: auth.actorId }, { transaction: t });
      await this.lines.destroy({ where: { business_id: auth.businessId, stock_transfer_register_id: existing.id }, transaction: t });
    } else {
      const code = await nextBusinessCode(this.sequelize, t, 'inventorymgmt.stock_transfer_register', 'stock_transfer_register_code', auth.businessId);

      header = await this.headers.create(
        {
          ...values,
          business_id: auth.businessId,
          stock_transfer_register_code: code,
          transfer_no: await nextDocNo(this.sequelize, t, 'inventorymgmt.stock_transfer_register', auth.businessId, year.id, 'ST', year.fy_label),
          status: 'draft',
          created_by: auth.actorId,
        },
        { transaction: t },
      );
    }

    await this.lines.bulkCreate(
      dto.lines.map((l, i) => {
        if (D(l.item_qty).lte(0)) throw new BadRequestException({ message: `Line ${i + 1}: quantity must be greater than zero`, details: { code: 'INVALID_QTY' } });

        return { business_id: auth.businessId, stock_transfer_register_id: header.id, line_no: i + 1, item_master_id: l.item_master_id, item_child_barcode_id: l.item_child_barcode_id ?? null, item_qty: qty(l.item_qty) };
      }),
      { transaction: t },
    );

    return header.id;
  }

  private assertStatus(header: StockTransferRegisterModel, allowed: string[], action: string) {
    if (!allowed.includes(header.status)) {
      throw new ConflictException({ message: `Cannot ${action} a ${header.status} transfer`, details: { code: 'INVALID_DOCUMENT_STATUS', allowed } });
    }
  }

  private async header(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.headers.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Stock transfer not found', details: { code: 'STOCK_TRANSFER_NOT_FOUND' } });

    return row;
  }
}
