import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { D, qty } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { AvailabilityQueryDto, CreateReservationDto, ReservationQueryDto } from './stock-reservation.dto';
import { StockReservationModel } from './stock-reservation.model';

/** Stock reservations and availability (SRD 5.34): available = on hand − active reservations; expired ones lapse. */
@Injectable()
export class StockReservationService {
  constructor(
    @InjectModel(StockReservationModel) private readonly reservations: typeof StockReservationModel,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, q: ReservationQueryDto) {
    await this.expire(businessId);

    const w = new SqlWhere('r.business_id = $1', businessId)
      .add('r.location_master_id = ?', q.location_master_id)
      .add('r.item_master_id = ?', q.item_master_id)
      .add('r.source_doc_id = ?', q.source_doc_id)
      .add('r.status = ?', q.status);

    return sqlPage(
      this.sequelize,
      `SELECT r.*, im.item_name FROM inventorymgmt.stock_reservation r JOIN inventorymgmt.item_master im ON im.business_id = r.business_id AND im.id = r.item_master_id WHERE ${w.sql}`,
      w.bind,
      'r.created_at DESC',
      q.page,
      q.pageSize,
    );
  }

  async create(auth: BusinessAuthUser, dto: CreateReservationDto) {
    await this.context.location(auth.businessId, dto.location_master_id);
    if (D(dto.reserved_qty).lte(0)) throw new BadRequestException({ message: 'Quantity must be greater than zero', details: { code: 'INVALID_QTY' } });

    const [avail] = await this.availability(auth.businessId, { location_master_id: dto.location_master_id, item_master_id: dto.item_master_id });

    if (!avail || D(avail.available).lt(dto.reserved_qty)) {
      throw new ConflictException({ message: `Only ${avail?.available ?? '0.000'} available to reserve`, details: { code: 'INSUFFICIENT_STOCK', available: avail?.available ?? '0.000' } });
    }

    return this.reservations.create({
      business_id: auth.businessId,
      location_master_id: dto.location_master_id,
      item_master_id: dto.item_master_id,
      item_child_barcode_id: dto.item_child_barcode_id ?? null,
      reserved_qty: qty(dto.reserved_qty),
      source_doc_type: 'manual',
      source_doc_id: randomUUID(),
      status: 'active',
      expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
      created_by: auth.actorId,
    });
  }

  async release(auth: BusinessAuthUser, id: string) {
    const r = await this.reservations.findOne({ where: { business_id: auth.businessId, id } });

    if (!r) throw new NotFoundException({ message: 'Reservation not found', details: { code: 'RESERVATION_NOT_FOUND' } });
    if (r.status !== 'active') throw new ConflictException({ message: `Reservation is ${r.status}`, details: { code: 'INVALID_DOCUMENT_STATUS' } });

    return r.update({ status: 'released' });
  }

  /** Per item at a location: on hand, reserved, quarantined (open), available. */
  async availability(businessId: string, q: AvailabilityQueryDto) {
    await this.expire(businessId);

    return this.sequelize.query<{ item_master_id: string; item_name: string; on_hand: string; reserved: string; quarantined: string; available: string }>(
      `SELECT im.id AS item_master_id, im.item_name,
              COALESCE(s.on_hand, 0) AS on_hand, COALESCE(r.reserved, 0) AS reserved, COALESCE(q.quarantined, 0) AS quarantined,
              round(COALESCE(s.on_hand, 0) - COALESCE(r.reserved, 0), 3) AS available
         FROM inventorymgmt.item_master im
         LEFT JOIN (SELECT item_master_id, sum(item_qty) AS on_hand FROM inventorymgmt.stock_register WHERE business_id = $1 AND location_master_id = $2 GROUP BY 1) s ON s.item_master_id = im.id
         LEFT JOIN (SELECT item_master_id, sum(reserved_qty - fulfilled_qty) AS reserved FROM inventorymgmt.stock_reservation
                     WHERE business_id = $1 AND location_master_id = $2 AND status = 'active' GROUP BY 1) r ON r.item_master_id = im.id
         LEFT JOIN (SELECT item_master_id, sum(item_qty - released_qty - written_off_qty) AS quarantined FROM inventorymgmt.stock_quarantine
                     WHERE business_id = $1 AND location_master_id = $2 AND status = 'quarantined' GROUP BY 1) q ON q.item_master_id = im.id
        WHERE im.business_id = $1 AND ($3::uuid IS NULL OR im.id = $3) AND (s.on_hand IS NOT NULL OR r.reserved IS NOT NULL OR q.quarantined IS NOT NULL OR $3::uuid IS NOT NULL)
        ORDER BY im.item_name`,
      { bind: [businessId, q.location_master_id, q.item_master_id ?? null], type: QueryTypes.SELECT },
    );
  }

  private expire(businessId: string) {
    return this.sequelize.query(
      `UPDATE inventorymgmt.stock_reservation SET status = 'expired', updated_at = now() WHERE business_id = $1 AND status = 'active' AND expires_at IS NOT NULL AND expires_at < now()`,
      { bind: [businessId] },
    );
  }
}
