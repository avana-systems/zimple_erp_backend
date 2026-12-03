import { Injectable, NotFoundException } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { SerialQueryDto } from './item-serial.dto';

/** Serial number tracking (SRD 5.31): where every serial-numbered unit is and the documents it passed through. */
@Injectable()
export class ItemSerialService {
  constructor(private readonly sequelize: Sequelize) {}

  list(businessId: string, q: SerialQueryDto) {
    const w = new SqlWhere('s.business_id = $1', businessId)
      .add('s.item_master_id = ?', q.item_master_id)
      .add('s.location_master_id = ?', q.location_master_id)
      .add('s.status = ?', q.status)
      .add('s.serial_no ILIKE ?', q.search ? `%${q.search}%` : undefined);

    return sqlPage(
      this.sequelize,
      `SELECT s.*, im.item_name, c.item_child_barcode, l.location_name FROM inventorymgmt.item_serial s
         JOIN inventorymgmt.item_master im ON im.business_id = s.business_id AND im.id = s.item_master_id
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = s.business_id AND c.id = s.item_child_barcode_id
         LEFT JOIN mastercreations.location_master l ON l.business_id = s.business_id AND l.id = s.location_master_id
        WHERE ${w.sql}`,
      w.bind,
      'im.item_name, s.serial_no',
      q.page,
      q.pageSize,
    );
  }

  /** A serial's current state and the stock movements of its lot through the documents that moved it. */
  async lookup(businessId: string, serialNo: string) {
    const units = await this.sequelize.query<Record<string, unknown> & { item_child_barcode_id: string; in_source_doc_id: string; out_source_doc_id: string | null }>(
      `SELECT s.*, im.item_name, c.item_child_barcode, c.batch_no, c.accounts_master_id AS supplier_id
         FROM inventorymgmt.item_serial s
         JOIN inventorymgmt.item_master im ON im.business_id = s.business_id AND im.id = s.item_master_id
         JOIN inventorymgmt.item_child_barcode c ON c.business_id = s.business_id AND c.id = s.item_child_barcode_id
        WHERE s.business_id = $1 AND s.serial_no = $2`,
      { bind: [businessId, serialNo.trim()], type: QueryTypes.SELECT },
    );

    if (!units.length) throw new NotFoundException({ message: `Serial ${serialNo} is not known`, details: { code: 'SERIAL_UNKNOWN' } });

    const history = await this.sequelize.query(
      `SELECT l.posted_at, l.movement_date, l.movement_type, l.qty, l.location_master_id, l.source_doc_type, l.source_doc_id
         FROM inventorymgmt.stock_ledger l
        WHERE l.business_id = $1 AND l.item_child_barcode_id = ANY($2::uuid[]) AND l.source_doc_id = ANY($3::uuid[])
        ORDER BY l.posted_at`,
      {
        bind: [businessId, units.map((u) => u.item_child_barcode_id), units.flatMap((u) => [u.in_source_doc_id, u.out_source_doc_id].filter(Boolean))],
        type: QueryTypes.SELECT,
      },
    );

    return { units, history };
  }
}
