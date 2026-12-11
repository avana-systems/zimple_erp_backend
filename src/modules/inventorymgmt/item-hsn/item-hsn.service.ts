import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessMasterCrudService } from '../../../common/crud/business-master-crud.service';
import { parseHsn } from '../../../common/utils/hsn.util';
import { ItemHsnModel } from './item-hsn.model';

@Injectable()
export class ItemHsnService extends BusinessMasterCrudService {
  protected readonly table = 'inventorymgmt.item_hsn' as const;
  protected readonly codeColumn = 'item_hsn_code';
  protected readonly nameColumn = 'item_hsn';
  protected readonly label = 'Item HSN';

  constructor(@InjectModel(ItemHsnModel) model: typeof ItemHsnModel, sequelize: Sequelize) {
    super(model, sequelize);
  }

  /**
   * "Verify" next to the HSN field: format (2/4/6/8 digits, SAC 99xxxx), chapter title, e-invoice digit rules, and the
   * business HSN master row with its default GST slab when the code is already known.
   */
  async verify(businessId: string, raw: string) {
    const check = parseHsn(raw);

    if (!check) {
      return { valid: false, code: raw.trim(), message: 'Not a valid HSN / SAC code: use 2, 4, 6 or 8 digits from a real tariff chapter (SAC: 6 digits starting 99)' };
    }

    const [master] = await this.sequelize.query<Record<string, unknown>>(
      `SELECT h.id AS item_hsn_id, h.item_hsn, h.item_hsn_desc, h.item_hsn_type, h.is_active, h.item_tax_master_id,
              t.item_tax_name, t.item_tax_rate, t.item_cess_rate
         FROM inventorymgmt.item_hsn h
         LEFT JOIN inventorymgmt.item_tax_master t ON t.business_id = h.business_id AND t.id = h.item_tax_master_id
        WHERE h.business_id = $1 AND h.item_hsn = $2`,
      { bind: [businessId, check.code], type: QueryTypes.SELECT },
    );

    return { valid: true, ...check, description: (master?.item_hsn_desc as string | null) ?? check.chapter_title, master: master ?? null };
  }
}
