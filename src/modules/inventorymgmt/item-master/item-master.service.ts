import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { AddItemBarcodeDto, CreateItemMasterDto, CreateVariantsDto, ItemMasterQueryDto, UpdateItemMasterDto } from './item-master.dto';
import { IItemMaster, ItemLookupResult } from './item-master.interface';
import { ItemBarcodeModel, ItemMasterIngredientModel, ItemMasterModel } from './item-master.model';

/** Product / Item Master with barcodes and ingredients (SRD §3.3 A, client ItemMaster + ItemBarcode). */
@Injectable()
export class ItemMasterService {
  constructor(
    @InjectModel(ItemMasterModel) private readonly itemModel: typeof ItemMasterModel,
    @InjectModel(ItemBarcodeModel) private readonly barcodeModel: typeof ItemBarcodeModel,
    @InjectModel(ItemMasterIngredientModel) private readonly ingredientModel: typeof ItemMasterIngredientModel,
    private readonly sequelize: Sequelize,
  ) {}

  async list(businessId: string, query: ItemMasterQueryDto): Promise<PaginationResponse<ItemMasterModel>> {
    const where: WhereOptions<IItemMaster> = { business_id: businessId };

    for (const key of ['item_category_id', 'item_group_id', 'item_brand_id', 'is_active'] as const) {
      if (query[key] !== undefined) Object.assign(where, { [key]: query[key] });
    }
    if (query.search) {
      const term = `%${query.search}%`;
      Object.assign(where, {
        [Op.or]: ['item_name', 'item_print_name', 'item_alias', 'item_master_product_code'].map((col) => ({ [col]: { [Op.iLike]: term } })),
      });
    }

    const { rows, count } = await this.itemModel.findAndCountAll({
      where,
      order: [['item_master_code', 'ASC']],
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });

    return PaginationResponse.of(rows, count, query.page, query.pageSize);
  }

  async get(businessId: string, id: string, transaction?: Transaction): Promise<ItemMasterModel> {
    const item = await this.itemModel.findOne({ where: { business_id: businessId, id }, transaction });

    if (!item) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });

    return item;
  }

  /** Item with its barcodes and ingredients. */
  async getDetail(businessId: string, id: string) {
    const item = await this.get(businessId, id);
    const [barcodes, ingredients] = await Promise.all([
      this.barcodeModel.findAll({ where: { business_id: businessId, item_master_id: id }, order: [['is_primary', 'DESC'], ['item_barcode_code', 'ASC']] }),
      this.ingredientModel.findAll({ where: { business_id: businessId, item_master_id: id }, order: [['sort_order', 'ASC']] }),
    ]);

    return { ...item.toJSON(), barcodes, ingredients };
  }

  create(auth: BusinessAuthUser, dto: CreateItemMasterDto) {
    const { barcodes = [], ingredient_ids = [], ...fields } = dto;

    return this.sequelize.transaction(async (transaction) => {
      await this.assertTree(auth.businessId, fields, transaction);

      const item = await this.itemModel.create(
        {
          ...fields,
          business_id: auth.businessId,
          item_master_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_master', 'item_master_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      );

      for (const [i, code] of barcodes.entries()) {
        await this.insertBarcode(auth, item.id, code, i === 0, transaction);
      }
      await this.replaceIngredients(auth.businessId, item.id, ingredient_ids, transaction);

      return item;
    }).then((item) => this.getDetail(auth.businessId, item.id));
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateItemMasterDto) {
    const { ingredient_ids, ...fields } = dto;

    await this.sequelize.transaction(async (transaction) => {
      const item = await this.get(auth.businessId, id, transaction);

      await this.assertTree(auth.businessId, { ...item.toJSON(), ...fields }, transaction);
      await item.update({ ...fields, updated_by: auth.actorId }, { transaction });
      if (ingredient_ids) await this.replaceIngredients(auth.businessId, id, ingredient_ids, transaction);
    });

    return this.getDetail(auth.businessId, id);
  }

  async addBarcode(auth: BusinessAuthUser, id: string, dto: AddItemBarcodeDto) {
    await this.sequelize.transaction(async (transaction) => {
      await this.get(auth.businessId, id, transaction);

      if (dto.is_primary) {
        await this.barcodeModel.update({ is_primary: false }, { where: { business_id: auth.businessId, item_master_id: id }, transaction });
      }
      await this.insertBarcode(auth, id, dto.item_barcode, dto.is_primary ?? false, transaction);
    });

    return this.getDetail(auth.businessId, id);
  }

  async removeBarcode(auth: BusinessAuthUser, id: string, barcodeId: string) {
    const deleted = await this.barcodeModel.destroy({ where: { business_id: auth.businessId, item_master_id: id, id: barcodeId } });

    if (!deleted) throw new NotFoundException({ message: 'Barcode not found', details: { code: 'BARCODE_NOT_FOUND' } });

    return this.getDetail(auth.businessId, id);
  }

  /**
   * Resolves a scanned code: a manufacturer barcode, a child barcode (lot) or a product code.
   * Child barcodes win, because they identify the exact price lot.
   */
  async lookup(businessId: string, code: string): Promise<ItemLookupResult> {
    const value = code.trim();
    const [lot] = await this.sequelize.query<ItemLookupResult['lot'] & { item_master_id: string }>(
      `SELECT id AS item_child_barcode_id, item_child_barcode, item_child_purchase_rate, item_child_mrp, item_child_sales_rate,
              batch_no, expiry_date, item_master_id
         FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_child_barcode = $2`,
      { bind: [businessId, value], type: QueryTypes.SELECT },
    );

    if (lot) {
      const { item_master_id, ...lotFields } = lot;

      return { match: 'child_barcode', item: (await this.get(businessId, item_master_id)).toJSON(), lot: lotFields };
    }

    const barcode = await this.barcodeModel.findOne({ where: { business_id: businessId, item_barcode: value } });

    if (barcode) return { match: 'item_barcode', item: (await this.get(businessId, barcode.item_master_id)).toJSON(), lot: null };

    const item = await this.itemModel.findOne({ where: { business_id: businessId, item_master_product_code: value } });

    if (item) return { match: 'product_code', item: item.toJSON(), lot: null };

    throw new NotFoundException({ message: `No item or lot for "${value}"`, details: { code: 'CODE_NOT_FOUND' } });
  }

  /**
   * Hybrid mother–child products (SRD 5.03-5.04): each variant is its own stock item (own barcodes, lots, prices)
   * that inherits the mother's classification, unit, GST and tracking flags.
   */
  async createVariants(auth: BusinessAuthUser, id: string, dto: CreateVariantsDto) {
    await this.sequelize.transaction(async (transaction) => {
      const mother = await this.get(auth.businessId, id, transaction);

      if (mother.item_structure === 'hybrid_child') throw new BadRequestException({ message: 'A variant cannot have variants', details: { code: 'ITEM_STRUCTURE_INVALID' } });
      if (mother.item_structure === 'club_master') throw new BadRequestException({ message: 'A club master cannot have variants', details: { code: 'ITEM_STRUCTURE_INVALID' } });

      const base = mother.toJSON();

      for (const v of dto.variants) {
        const child = await this.itemModel.create(
          {
            business_id: auth.businessId,
            item_master_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_master', 'item_master_code', auth.businessId),
            item_name: v.item_name ?? `${base.item_name} ${Object.values(v.variant_attributes).join(' ')}`.trim(),
            item_print_name: base.item_print_name,
            item_master_product_code: v.item_master_product_code ?? null,
            item_unit_id: base.item_unit_id,
            item_size: base.item_size,
            item_type_id: base.item_type_id,
            item_category_id: base.item_category_id,
            item_group_id: base.item_group_id,
            item_sub_group_id: base.item_sub_group_id,
            item_brand_id: base.item_brand_id,
            item_hsn_id: base.item_hsn_id,
            item_tax_master_id: base.item_tax_master_id,
            item_default_mrp: v.item_default_mrp ?? base.item_default_mrp,
            item_default_sales_rate: v.item_default_sales_rate ?? base.item_default_sales_rate,
            item_is_batch_tracked: base.item_is_batch_tracked,
            item_is_expiry_tracked: base.item_is_expiry_tracked,
            item_is_serial_tracked: base.item_is_serial_tracked,
            item_structure: 'hybrid_child',
            parent_item_master_id: mother.id,
            variant_attributes: v.variant_attributes,
            created_by: auth.actorId,
          },
          { transaction },
        );

        for (const [i, code] of (v.barcodes ?? []).entries()) await this.insertBarcode(auth, child.id, code, i === 0, transaction);
      }

      if (mother.item_structure !== 'hybrid_mother') await mother.update({ item_structure: 'hybrid_mother', updated_by: auth.actorId }, { transaction });
    });

    return this.structure(auth.businessId, id);
  }

  /** Mother with its variants, or a club master with its members, each with on-hand stock (SRD 5.04 / 5.06). */
  async structure(businessId: string, id: string) {
    const item = await this.get(businessId, id);
    const motherId = item.item_structure === 'hybrid_child' ? item.parent_item_master_id : item.id;
    const onHand = `COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = im.business_id AND r.item_master_id = im.id), 0)`;
    const variants = await this.sequelize.query(
      `SELECT im.id, im.item_master_code, im.item_name, im.item_master_product_code, im.variant_attributes, im.item_default_mrp, im.item_default_sales_rate, im.is_active,
              ${onHand} AS on_hand
         FROM inventorymgmt.item_master im WHERE im.business_id = $1 AND im.parent_item_master_id = $2 ORDER BY im.item_name`,
      { bind: [businessId, motherId], type: QueryTypes.SELECT },
    );
    const members = await this.sequelize.query(
      `SELECT im.id, im.item_master_code, im.item_name, cm.conversion_qty, ${onHand} AS on_hand, round(${onHand} * cm.conversion_qty, 3) AS on_hand_in_master_units
         FROM inventorymgmt.item_club_member cm JOIN inventorymgmt.item_master im ON im.business_id = cm.business_id AND im.id = cm.member_item_id
        WHERE cm.business_id = $1 AND cm.club_master_item_id = $2 ORDER BY cm.sort_order, im.item_name`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { item: item.toJSON(), mother_item_master_id: motherId, variants, club_members: members };
  }

  /** Group must sit in the item's category and sub group in its group. */
  private async assertTree(
    businessId: string,
    item: Pick<Partial<IItemMaster>, 'item_category_id' | 'item_group_id' | 'item_sub_group_id'>,
    transaction: Transaction,
  ) {
    const check = async (sql: string, bind: unknown[], message: string) => {
      const [row] = await this.sequelize.query<{ ok: boolean }>(sql, { bind, type: QueryTypes.SELECT, transaction });

      if (!row?.ok) throw new BadRequestException({ message, details: { code: 'ITEM_TREE_MISMATCH' } });
    };

    if (item.item_group_id) {
      await check(
        'SELECT item_category_id IS NOT DISTINCT FROM $3::uuid OR $3::uuid IS NULL AS ok FROM inventorymgmt.item_group WHERE business_id = $1 AND id = $2',
        [businessId, item.item_group_id, item.item_category_id ?? null],
        'Item group does not belong to the item category',
      );
    }
    if (item.item_sub_group_id) {
      if (!item.item_group_id) throw new BadRequestException({ message: 'item_group_id is required with a sub group', details: { code: 'ITEM_TREE_MISMATCH' } });
      await check(
        'SELECT item_group_id = $3::uuid AS ok FROM inventorymgmt.item_sub_group WHERE business_id = $1 AND id = $2',
        [businessId, item.item_sub_group_id, item.item_group_id],
        'Item sub group does not belong to the item group',
      );
    }
  }

  private async insertBarcode(auth: BusinessAuthUser, itemId: string, code: string, primary: boolean, transaction: Transaction) {
    await this.barcodeModel.create(
      {
        business_id: auth.businessId,
        item_master_id: itemId,
        item_barcode: code,
        is_primary: primary,
        item_barcode_code: await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_barcode', 'item_barcode_code', auth.businessId),
        created_by: auth.actorId,
      },
      { transaction },
    );
  }

  private async replaceIngredients(businessId: string, itemId: string, ingredientIds: string[], transaction: Transaction) {
    await this.ingredientModel.destroy({ where: { business_id: businessId, item_master_id: itemId }, transaction });

    if (ingredientIds.length) {
      await this.ingredientModel.bulkCreate(
        ingredientIds.map((ingredientId, i) => ({
          business_id: businessId,
          item_master_id: itemId,
          item_ingredients_master_id: ingredientId,
          sort_order: i + 1,
          content_pct: null,
        })),
        { transaction },
      );
    }
  }
}
