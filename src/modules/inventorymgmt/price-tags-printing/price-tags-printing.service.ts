import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { D, money } from '../../../common/utils/money.util';
import { PostingContextService } from '../stock-register/posting-context.service';
import { PriceTagsQueryDto, PrintPriceTagsDto } from './price-tags-printing.dto';
import { IPriceTagsPrinting, PriceTagLabel } from './price-tags-printing.interface';
import { PriceTagsPrintingModel } from './price-tags-printing.model';

interface LotLabelRow {
  item_child_barcode_id: string;
  item_master_id: string;
  item_name: string;
  item_print_name: string | null;
  item_size: string | null;
  unit: string | null;
  child_barcode: string;
  item_barcode: string | null;
  item_mrp: string | null;
  item_sale_rate: string | null;
  batch_no: string | null;
  expiry_date: string | null;
}

/** Price tag / shelf label printing (SRD §3.3 G): logs each print and returns label data for the printer. */
@Injectable()
export class PriceTagsPrintingService {
  constructor(
    @InjectModel(PriceTagsPrintingModel) private readonly model: typeof PriceTagsPrintingModel,
    private readonly context: PostingContextService,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: PriceTagsQueryDto) {
    const where: WhereOptions<IPriceTagsPrinting> = { business_id: businessId };

    if (query.location_master_id) Object.assign(where, { location_master_id: query.location_master_id });
    if (query.item_master_id) Object.assign(where, { item_master_id: query.item_master_id });

    const { rows, count } = await this.model.findAndCountAll({
      where,
      order: [['price_tags_printing_code', 'DESC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  print(auth: BusinessAuthUser, dto: PrintPriceTagsDto): Promise<{ labels: PriceTagLabel[]; total_copies: number }> {
    return this.sequelize.transaction(async (transaction) => {
      const location = await this.context.location(auth.businessId, dto.location_master_id, transaction);
      const labels: PriceTagLabel[] = [];

      for (const line of dto.lines) {
        const [lot] = await this.sequelize.query<LotLabelRow>(
          `SELECT c.id AS item_child_barcode_id, c.item_master_id, im.item_name, im.item_print_name, im.item_size::text, u.item_unit_name AS unit,
                  c.item_child_barcode AS child_barcode, c.item_child_mrp AS item_mrp, c.item_child_sales_rate AS item_sale_rate,
                  c.batch_no, c.expiry_date,
                  (SELECT b.item_barcode FROM inventorymgmt.item_barcode b
                    WHERE b.business_id = c.business_id AND b.item_master_id = c.item_master_id ORDER BY b.is_primary DESC, b.item_barcode_code LIMIT 1) AS item_barcode
             FROM inventorymgmt.item_child_barcode c
             JOIN inventorymgmt.item_master im ON im.business_id = c.business_id AND im.id = c.item_master_id
             LEFT JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
            WHERE c.business_id = $1 AND c.id = $2`,
          { bind: [auth.businessId, line.item_child_barcode_id], type: QueryTypes.SELECT, transaction },
        );

        if (!lot) throw new BadRequestException({ message: 'Lot not found', details: { code: 'LOT_NOT_FOUND', item_child_barcode_id: line.item_child_barcode_id } });

        const discountPct = D(line.item_discount_percent ?? 0);

        if (discountPct.isNegative() || discountPct.gt(100)) {
          throw new BadRequestException({ message: 'Discount must be between 0 and 100%', details: { code: 'INVALID_DISCOUNT' } });
        }

        const copies = line.copies ?? 1;
        const discountRate = lot.item_sale_rate === null ? null : money(D(lot.item_sale_rate).times(D(100).minus(discountPct)).div(100));

        await this.model.create(
          {
            business_id: auth.businessId,
            price_tags_printing_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.price_tags_printing', 'price_tags_printing_code', auth.businessId),
            location_master_id: location.id,
            item_master_id: lot.item_master_id,
            item_child_barcode_id: lot.item_child_barcode_id,
            item_barcode: lot.item_barcode,
            child_barcode: lot.child_barcode,
            item_mrp: lot.item_mrp,
            item_sale_rate: lot.item_sale_rate,
            item_discount_percent: discountPct.toFixed(4),
            item_discount_rate: discountRate,
            copies,
            item_row_total: discountRate === null ? null : money(D(discountRate).times(copies)),
            created_by: auth.actorId,
          },
          { transaction },
        );

        labels.push({
          item_name: lot.item_name,
          item_print_name: lot.item_print_name,
          item_size: lot.item_size,
          unit: lot.unit,
          child_barcode: lot.child_barcode,
          item_barcode: lot.item_barcode,
          item_mrp: lot.item_mrp,
          item_sale_rate: lot.item_sale_rate,
          item_discount_percent: discountPct.toFixed(2),
          item_discount_rate: discountRate,
          batch_no: lot.batch_no,
          expiry_date: lot.expiry_date,
          copies,
        });
      }

      return { labels, total_copies: labels.reduce((sum, l) => sum + l.copies, 0) };
    });
  }
}
