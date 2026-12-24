import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Op, QueryTypes, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { PaginationResponse } from '../../../common/dto/pagination-response.dto';
import { checkBarcode, inStoreEan13 } from '../../../common/utils/barcode.util';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { parseHsn } from '../../../common/utils/hsn.util';
import { D, qty } from '../../../common/utils/money.util';
import { MediaStorageService } from '../../media/media-storage.service';
import {
  AddItemBarcodeDto,
  BundleComponentDto,
  CreateItemMasterDto,
  CreateVariantsDto,
  DuplicateItemDto,
  GenerateBarcodeDto,
  ItemCategoryLinkDto,
  ItemMasterQueryDto,
  SkuSuggestionQueryDto,
  UpdateItemMasterDto,
} from './item-master.dto';
import { IItemMaster, ItemLookupResult, ItemStructure, ItemTrackingType, trackingTypeOf } from './item-master.interface';
import {
  ItemBarcodeModel,
  ItemBundleComponentModel,
  ItemMasterCategoryLinkModel,
  ItemMasterImageModel,
  ItemMasterIngredientModel,
  ItemMasterModel,
} from './item-master.model';

type ItemFields = Partial<Omit<IItemMaster, 'business_id' | 'id' | 'item_master_code' | 'version' | 'created_at' | 'updated_at'>>;

/** Structures that cannot be a bundle component: they hold no stock of their own or roll other items up. */
const NOT_A_COMPONENT: ItemStructure[] = ['bundle', 'hybrid_mother', 'club_master'];

const bad = (message: string, code: string, extra: Record<string, unknown> = {}) => new BadRequestException({ message, details: { code, ...extra } });

/** Drops keys whose value is undefined (DTO instances carry every declared property). */
function defined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/**
 * Product / Item Master (SRD §3.3 A, client ItemMaster + ItemBarcode) behind the "Create & Edit Item" screen:
 * identity and SKU, barcodes (GS1 check digits), tracking type (simple / advanced / hybrid bundle), parent product
 * for variants, HSN + GST slab + GST treatment, packaging units, primary and secondary categories, descriptions,
 * ingredients and nutrition. Images live in ItemImageService, the catalog list in ItemCatalogService.
 */
@Injectable()
export class ItemMasterService {
  constructor(
    @InjectModel(ItemMasterModel) private readonly itemModel: typeof ItemMasterModel,
    @InjectModel(ItemBarcodeModel) private readonly barcodeModel: typeof ItemBarcodeModel,
    @InjectModel(ItemMasterIngredientModel) private readonly ingredientModel: typeof ItemMasterIngredientModel,
    @InjectModel(ItemMasterCategoryLinkModel) private readonly linkModel: typeof ItemMasterCategoryLinkModel,
    @InjectModel(ItemBundleComponentModel) private readonly bundleModel: typeof ItemBundleComponentModel,
    @InjectModel(ItemMasterImageModel) private readonly imageModel: typeof ItemMasterImageModel,
    private readonly storage: MediaStorageService,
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
        [Op.or]: [
          ...['item_name', 'item_print_name', 'item_alias', 'item_master_product_code'].map((col) => ({ [col]: { [Op.iLike]: term } })),
          Sequelize.literal(
            `EXISTS (SELECT 1 FROM inventorymgmt.item_barcode b WHERE b.business_id = "ItemMasterModel"."business_id" AND b.item_master_id = "ItemMasterModel"."id" AND b.item_barcode = ${this.sequelize.escape(query.search.trim())})`,
          ),
        ],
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

  async get(businessId: string, id: string, transaction?: Transaction, lock = false): Promise<ItemMasterModel> {
    const item = await this.itemModel.findOne({ where: { business_id: businessId, id }, transaction, ...(lock && transaction ? { lock: transaction.LOCK.UPDATE } : {}) });

    if (!item) throw new NotFoundException({ message: 'Item not found', details: { code: 'ITEM_NOT_FOUND' } });

    return item;
  }

  /**
   * Everything the item screen shows: the item with its display names (units + UQC, HSN, GST split, category path,
   * brand, parent), barcodes, ingredients, secondary categories, bundle components, images, stock by location,
   * e-invoice readiness and who created / last changed it.
   */
  async getDetail(businessId: string, id: string) {
    const item = await this.get(businessId, id);
    const [labels] = await this.sequelize.query<Record<string, unknown>>(
      `SELECT u.item_unit_name, u.item_unit_uqc_code, su.item_unit_name AS item_size_unit_name, su.item_unit_uqc_code AS item_size_unit_uqc_code,
              cu.item_unit_name AS item_case_unit_name, cu.item_unit_uqc_code AS item_case_unit_uqc_code,
              ty.item_type_name, ty.is_stock_tracked,
              h.item_hsn, h.item_hsn_desc, h.item_hsn_type, h.item_tax_master_id AS hsn_item_tax_master_id,
              t.item_tax_name, t.item_tax_symbol, t.item_tax_rate, t.item_cess_rate,
              c.item_category_name, g.item_group_name, sg.item_sub_group_name, b.item_brand_name,
              p.item_name AS parent_item_name, p.item_master_code AS parent_item_master_code, p.item_master_product_code AS parent_item_master_product_code,
              (SELECT count(*)::int FROM inventorymgmt.item_master v WHERE v.business_id = im.business_id AND v.parent_item_master_id = COALESCE(im.parent_item_master_id, im.id)) AS variant_count
         FROM inventorymgmt.item_master im
         JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
         JOIN inventorymgmt.item_type ty ON ty.business_id = im.business_id AND ty.id = im.item_type_id
         JOIN inventorymgmt.item_tax_master t ON t.business_id = im.business_id AND t.id = im.item_tax_master_id
         LEFT JOIN inventorymgmt.item_unit su ON su.business_id = im.business_id AND su.id = im.item_size_unit_id
         LEFT JOIN inventorymgmt.item_unit cu ON cu.business_id = im.business_id AND cu.id = im.item_case_unit_id
         LEFT JOIN inventorymgmt.item_hsn h ON h.business_id = im.business_id AND h.id = im.item_hsn_id
         LEFT JOIN inventorymgmt.item_category c ON c.business_id = im.business_id AND c.id = im.item_category_id
         LEFT JOIN inventorymgmt.item_group g ON g.business_id = im.business_id AND g.id = im.item_group_id
         LEFT JOIN inventorymgmt.item_sub_group sg ON sg.business_id = im.business_id AND sg.id = im.item_sub_group_id
         LEFT JOIN inventorymgmt.item_brand b ON b.business_id = im.business_id AND b.id = im.item_brand_id
         LEFT JOIN inventorymgmt.item_master p ON p.business_id = im.business_id AND p.id = im.parent_item_master_id
        WHERE im.business_id = $1 AND im.id = $2`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );
    const [barcodes, ingredients, secondaryCategories, components, images, stock, actors, einvoice] = await Promise.all([
      this.barcodeModel.findAll({ where: { business_id: businessId, item_master_id: id }, order: [['is_primary', 'DESC'], ['item_barcode_code', 'ASC']] }),
      this.sequelize.query(
        `SELECT i.item_ingredients_master_id, m.ingredient_name, m.ingredient_is_red_dot, i.sort_order, i.content_pct
           FROM inventorymgmt.item_master_ingredient i
           LEFT JOIN inventorymgmt.item_ingredients_master m ON m.business_id = i.business_id AND m.id = i.item_ingredients_master_id
          WHERE i.business_id = $1 AND i.item_master_id = $2 ORDER BY i.sort_order`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.sequelize.query(
        `SELECT l.id, l.item_category_id, c.item_category_name, l.item_group_id, g.item_group_name, l.item_sub_group_id, sg.item_sub_group_name, l.sort_order
           FROM inventorymgmt.item_master_category_link l
           JOIN inventorymgmt.item_category c ON c.business_id = l.business_id AND c.id = l.item_category_id
           LEFT JOIN inventorymgmt.item_group g ON g.business_id = l.business_id AND g.id = l.item_group_id
           LEFT JOIN inventorymgmt.item_sub_group sg ON sg.business_id = l.business_id AND sg.id = l.item_sub_group_id
          WHERE l.business_id = $1 AND l.item_master_id = $2 ORDER BY l.sort_order`,
        { bind: [businessId, id], type: QueryTypes.SELECT },
      ),
      this.bundleLines(businessId, id),
      this.imageModel.findAll({ where: { business_id: businessId, item_master_id: id }, order: [['is_primary', 'DESC'], ['sort_order', 'ASC'], ['created_at', 'ASC']] }),
      this.stockByLocation(businessId, id, item.item_structure),
      this.actors(businessId, [item.created_by, item.updated_by]),
      this.einvoiceEnabled(businessId),
    ]);

    const rate = D((labels?.item_tax_rate as string) ?? 0);
    const hsn = labels?.item_hsn ? parseHsn(labels.item_hsn as string) : null;
    const missing = [
      !item.item_print_name && 'item_print_name',
      !item.item_hsn_id && 'item_hsn_id',
      !item.item_category_id && 'item_category_id',
      !item.item_group_id && 'item_group_id',
      !labels?.item_unit_uqc_code && 'item_unit_id (unit has no GST UQC code)',
      hsn && !hsn.meets_4_digit_rule && 'item_hsn (at least 4 digits)',
    ].filter((m): m is string => !!m);

    return {
      ...item.toJSON(),
      item_tracking_type: trackingTypeOf(item),
      ...labels,
      gst: {
        treatment: item.item_gst_treatment,
        rate: rate.toFixed(2),
        cgst_rate: rate.div(2).toFixed(2),
        sgst_rate: rate.div(2).toFixed(2),
        igst_rate: rate.toFixed(2),
        cess_rate: D((labels?.item_cess_rate as string) ?? 0).toFixed(2),
        hsn_slab_mismatch: !!labels?.hsn_item_tax_master_id && labels.hsn_item_tax_master_id !== item.item_tax_master_id,
      },
      category_path: [labels?.item_category_name, labels?.item_group_name, labels?.item_sub_group_name].filter(Boolean).join(' > ') || null,
      barcodes,
      ingredients,
      secondary_categories: secondaryCategories,
      bundle_components: components,
      images: images.map((img) => this.imageView(img)),
      stock,
      compliance: { einvoice_enabled: einvoice, einvoice_ready: missing.length === 0, missing },
      created_by_actor: actors.get(item.created_by ?? '') ?? null,
      updated_by_actor: actors.get(item.updated_by ?? '') ?? null,
    };
  }

  // ------------------------------------------------------------------ create / update

  create(auth: BusinessAuthUser, dto: CreateItemMasterDto) {
    const {
      barcodes = [],
      ingredient_ids = [],
      secondary_categories = [],
      bundle_components,
      item_tracking_type,
      item_hsn,
      parent_item_master_id,
      variant_attributes,
      ...rest
    } = dto;
    const fields = defined(rest) as ItemFields & { item_name: string; item_unit_id: string; item_type_id: string; item_tax_master_id: string };

    return this.sequelize
      .transaction(async (transaction) => {
        const code = await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_master', 'item_master_code', auth.businessId);

        if (item_hsn) fields.item_hsn_id = await this.resolveHsn(auth, item_hsn, fields.item_tax_master_id, transaction);
        Object.assign(fields, this.trackingFlags(item_tracking_type));
        if (item_tracking_type === 'hybrid') {
          if (!bundle_components?.length) throw bad('A hybrid (bundle) item needs bundle_components', 'BUNDLE_COMPONENTS_REQUIRED', { field: 'bundle_components' });
          if (!fields.item_default_sales_rate) throw bad('A hybrid (bundle) item needs item_default_sales_rate: it has no lots to price from', 'RATE_REQUIRED', { field: 'item_default_sales_rate' });
        } else if (bundle_components?.length) {
          throw bad('bundle_components need item_tracking_type "hybrid"', 'ITEM_STRUCTURE_INVALID', { field: 'bundle_components' });
        }

        await this.validate(auth.businessId, null, fields, transaction);
        // Local, not written back to fields: a retried transaction generates the SKU afresh.
        const sku = fields.item_master_product_code ?? (await this.generateSku(auth.businessId, fields.item_name, fields.item_category_id ?? null, transaction));
        await this.assertSkuFree(auth.businessId, sku, null, transaction);

        const item = await this.itemModel.create(
          { ...fields, item_master_product_code: sku, business_id: auth.businessId, item_master_code: code, item_structure: item_tracking_type === 'hybrid' ? 'bundle' : 'simple', created_by: auth.actorId },
          { transaction },
        );

        for (const [i, barcode] of barcodes.entries()) await this.insertBarcode(auth, item.id, barcode, i === 0, transaction);
        await this.replaceIngredients(auth.businessId, item.id, ingredient_ids, transaction);
        await this.replaceCategoryLinks(auth, item.id, secondary_categories, transaction);
        if (bundle_components?.length) await this.replaceBundle(auth, item, bundle_components, transaction);
        if (parent_item_master_id) await this.linkParent(auth, item, parent_item_master_id, variant_attributes ?? null, transaction);

        return item;
      })
      .then((item) => this.getDetail(auth.businessId, item.id));
  }

  async update(auth: BusinessAuthUser, id: string, dto: UpdateItemMasterDto) {
    const { ingredient_ids, secondary_categories, bundle_components, item_tracking_type, item_hsn, parent_item_master_id, variant_attributes, version, ...rest } = dto;
    const fields = defined(rest) as ItemFields;

    await this.sequelize.transaction(async (transaction) => {
      const item = await this.get(auth.businessId, id, transaction, true);

      if (version !== undefined && version !== item.version) {
        throw new ConflictException({
          message: 'Someone saved this item after you opened it; reload it and apply your changes again',
          details: { code: 'VERSION_CONFLICT', current_version: item.version },
        });
      }

      if (item_hsn) fields.item_hsn_id = await this.resolveHsn(auth, item_hsn, fields.item_tax_master_id ?? item.item_tax_master_id, transaction);

      // Tracking type: switching into / out of a bundle changes the structure.
      let structure = item.item_structure;

      if (item_tracking_type) {
        Object.assign(fields, this.trackingFlags(item_tracking_type));
        if (item_tracking_type === 'hybrid' && structure !== 'bundle') {
          await this.assertCanBecomeBundle(auth.businessId, item, transaction);
          structure = 'bundle';
        } else if (item_tracking_type !== 'hybrid' && structure === 'bundle') {
          await this.bundleModel.destroy({ where: { business_id: auth.businessId, bundle_item_master_id: id }, transaction });
          structure = 'simple';
        }
      }
      if (bundle_components && structure !== 'bundle') throw bad('bundle_components need item_tracking_type "hybrid"', 'ITEM_STRUCTURE_INVALID', { field: 'bundle_components' });
      if (structure === 'bundle') {
        const hasComponents = bundle_components?.length || (await this.bundleModel.count({ where: { business_id: auth.businessId, bundle_item_master_id: id }, transaction }));

        if (!hasComponents) throw bad('A hybrid (bundle) item needs bundle_components', 'BUNDLE_COMPONENTS_REQUIRED', { field: 'bundle_components' });
        if (!(fields.item_default_sales_rate ?? item.item_default_sales_rate)) throw bad('A hybrid (bundle) item needs item_default_sales_rate', 'RATE_REQUIRED', { field: 'item_default_sales_rate' });
      }

      await this.validate(auth.businessId, item, fields, transaction);
      if (fields.item_master_product_code && fields.item_master_product_code !== item.item_master_product_code) {
        await this.assertSkuFree(auth.businessId, fields.item_master_product_code, id, transaction);
      }

      await item.update({ ...fields, item_structure: structure, updated_by: auth.actorId }, { transaction });

      if (bundle_components) await this.replaceBundle(auth, item, bundle_components, transaction);
      if (parent_item_master_id !== undefined) {
        if (parent_item_master_id === null) await this.unlinkParent(auth, item, transaction);
        else await this.linkParent(auth, item, parent_item_master_id, variant_attributes ?? item.variant_attributes, transaction);
      } else if (variant_attributes !== undefined) {
        if (item.item_structure !== 'hybrid_child') throw bad('variant_attributes apply to items with a parent product', 'ITEM_STRUCTURE_INVALID', { field: 'variant_attributes' });
        await item.update({ variant_attributes }, { transaction });
      }
      if (ingredient_ids) await this.replaceIngredients(auth.businessId, id, ingredient_ids, transaction);
      if (secondary_categories) await this.replaceCategoryLinks(auth, id, secondary_categories, transaction);
    });

    return this.getDetail(auth.businessId, id);
  }

  /** Replaces a bundle's components ("Hybrid Item" BOM). */
  async setBundleComponents(auth: BusinessAuthUser, id: string, components: BundleComponentDto[]) {
    await this.sequelize.transaction(async (transaction) => {
      const item = await this.get(auth.businessId, id, transaction, true);

      if (item.item_structure !== 'bundle') throw bad('Only a hybrid (bundle) item has components; set item_tracking_type "hybrid" first', 'ITEM_STRUCTURE_INVALID');
      await this.replaceBundle(auth, item, components, transaction);
      await item.update({ updated_by: auth.actorId }, { transaction });
    });

    return this.getDetail(auth.businessId, id);
  }

  /**
   * "Duplicate as Variant" / duplicate: copies the item's master data (not its barcodes, SKU or stock) into a new item.
   * As a variant the copy joins the source's parent product; a source without a parent becomes the parent.
   */
  async duplicate(auth: BusinessAuthUser, id: string, dto: DuplicateItemDto) {
    const copied: string[] = [];

    try {
      const newId = await this.sequelize.transaction(async (transaction) => {
        // A retried transaction (connection lost) starts over: drop the image copies the rolled-back attempt made.
        if (copied.length) await Promise.all(copied.splice(0).map((key) => this.storage.remove(key)));

        const source = await this.get(auth.businessId, id, transaction, true);
        let parentId: string | null = null;

        if (dto.as_variant) {
          if (source.item_structure === 'bundle' || source.item_structure === 'club_master') {
            throw bad(`A ${source.item_structure === 'bundle' ? 'hybrid (bundle)' : 'club master'} item cannot have variants`, 'ITEM_STRUCTURE_INVALID');
          }
          parentId = source.item_structure === 'hybrid_child' ? source.parent_item_master_id : source.id;
        }

        const s = source.toJSON();
        const code = await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_master', 'item_master_code', auth.businessId);
        const name = dto.item_name ?? `${s.item_name} (Copy)`;
        const sku = dto.item_master_product_code ?? (await this.generateSku(auth.businessId, name, s.item_category_id, transaction));

        await this.assertSkuFree(auth.businessId, sku, null, transaction);

        const copy = await this.itemModel.create(
          {
            business_id: auth.businessId,
            item_master_code: code,
            item_name: name,
            item_print_name: s.item_print_name,
            item_alias: null,
            item_master_product_code: sku,
            item_unit_id: s.item_unit_id,
            item_size: dto.item_size ?? s.item_size,
            item_size_unit_id: s.item_size_unit_id,
            item_type_id: s.item_type_id,
            item_category_id: s.item_category_id,
            item_group_id: s.item_group_id,
            item_sub_group_id: s.item_sub_group_id,
            item_brand_id: s.item_brand_id,
            item_hsn_id: s.item_hsn_id,
            item_tax_master_id: s.item_tax_master_id,
            item_gst_treatment: s.item_gst_treatment,
            item_case_size: s.item_case_size,
            item_case_unit_id: s.item_case_unit_id,
            item_shelf: s.item_shelf,
            item_desc: s.item_desc,
            item_ingredients_text: s.item_ingredients_text,
            item_nutrition: s.item_nutrition,
            item_default_mrp: s.item_default_mrp,
            item_default_sales_rate: s.item_default_sales_rate,
            item_is_batch_tracked: s.item_is_batch_tracked,
            item_is_expiry_tracked: s.item_is_expiry_tracked,
            item_is_serial_tracked: s.item_is_serial_tracked,
            item_structure: s.item_structure === 'bundle' ? 'bundle' : 'simple',
            created_by: auth.actorId,
          },
          { transaction },
        );

        await this.sequelize.query(
          `INSERT INTO inventorymgmt.item_master_ingredient (business_id, item_master_id, item_ingredients_master_id, sort_order, content_pct)
           SELECT business_id, $3, item_ingredients_master_id, sort_order, content_pct FROM inventorymgmt.item_master_ingredient WHERE business_id = $1 AND item_master_id = $2`,
          { bind: [auth.businessId, id, copy.id], transaction },
        );
        await this.sequelize.query(
          `INSERT INTO inventorymgmt.item_master_category_link (business_id, item_master_id, item_category_id, item_group_id, item_sub_group_id, sort_order, created_by)
           SELECT business_id, $3, item_category_id, item_group_id, item_sub_group_id, sort_order, $4 FROM inventorymgmt.item_master_category_link WHERE business_id = $1 AND item_master_id = $2`,
          { bind: [auth.businessId, id, copy.id, auth.actorId], transaction },
        );
        await this.sequelize.query(
          `INSERT INTO inventorymgmt.item_bundle_component (business_id, bundle_item_master_id, component_item_master_id, component_qty, sort_order, created_by)
           SELECT business_id, $3, component_item_master_id, component_qty, sort_order, $4 FROM inventorymgmt.item_bundle_component WHERE business_id = $1 AND bundle_item_master_id = $2`,
          { bind: [auth.businessId, id, copy.id, auth.actorId], transaction },
        );

        if (dto.copy_images ?? true) {
          const images = await this.imageModel.findAll({ where: { business_id: auth.businessId, item_master_id: id }, transaction });

          for (const img of images) {
            const key = `item-images/${randomUUID()}.${img.storage_key.split('.').pop()}`;

            await this.storage.copy(img.storage_key, key);
            copied.push(key);
            await this.imageModel.create(
              {
                business_id: auth.businessId,
                item_master_id: copy.id,
                image_view: img.image_view,
                is_primary: img.is_primary,
                sort_order: img.sort_order,
                storage_key: key,
                file_name: img.file_name,
                mime_type: img.mime_type,
                file_size: img.file_size,
                width_px: img.width_px,
                height_px: img.height_px,
                created_by: auth.actorId,
              },
              { transaction },
            );
          }
        }

        if (parentId) await this.linkParent(auth, copy, parentId, dto.variant_attributes ?? null, transaction);

        return copy.id;
      });

      return this.getDetail(auth.businessId, newId);
    } catch (error) {
      await Promise.all(copied.map((key) => this.storage.remove(key)));
      throw error;
    }
  }

  // ------------------------------------------------------------------ SKU, barcodes, lookup

  /** "Auto" next to the SKU field: CATEGORY-NAME-NNN, e.g. Edible Oils + "Fortune Sunlite…" gives OIL-FOR-001. */
  async suggestSku(businessId: string, q: SkuSuggestionQueryDto) {
    return { item_master_product_code: await this.generateSku(businessId, q.item_name, q.item_category_id ?? null) };
  }

  /** Is a scanned / typed barcode well-formed and free? (EAN field, before saving) */
  async checkBarcodeCode(businessId: string, code: string, excludeItemId?: string) {
    const value = code.trim();
    const check = checkBarcode(value);
    const owner = await this.barcodeOwner(businessId, value);

    return {
      item_barcode: value,
      ...check,
      valid: /^[0-9A-Za-z\-.]{4,64}$/.test(value) && check.check_digit_valid !== false,
      in_use: !!owner && owner.item_master_id !== excludeItemId,
      used_by: owner && owner.item_master_id !== excludeItemId ? owner : null,
    };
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

  /** Gives an item without a manufacturer barcode an in-store EAN-13 ("2" + serial + check digit) for shelf labels. */
  async generateBarcode(auth: BusinessAuthUser, id: string, dto: GenerateBarcodeDto) {
    await this.sequelize.transaction(async (transaction) => {
      await this.get(auth.businessId, id, transaction);
      // Locks item_barcode numbering for the business, so two generations cannot pick the same serial.
      const barcodeCode = await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_barcode', 'item_barcode_code', auth.businessId);
      const [{ last }] = await this.sequelize.query<{ last: string | null }>(
        `SELECT max(substring(item_barcode FROM 2 FOR 11)) AS last FROM inventorymgmt.item_barcode WHERE business_id = $1 AND item_barcode ~ '^2[0-9]{12}$'`,
        { bind: [auth.businessId], type: QueryTypes.SELECT, transaction },
      );
      let serial = Number(last ?? 0) + 1;
      let code = inStoreEan13(serial);

      while (await this.barcodeOwner(auth.businessId, code, transaction)) code = inStoreEan13(++serial);

      const hasPrimary = await this.barcodeModel.count({ where: { business_id: auth.businessId, item_master_id: id, is_primary: true }, transaction });
      const primary = dto.is_primary ?? !hasPrimary;

      if (primary) await this.barcodeModel.update({ is_primary: false }, { where: { business_id: auth.businessId, item_master_id: id }, transaction });
      await this.barcodeModel.create(
        { business_id: auth.businessId, item_master_id: id, item_barcode: code, is_primary: primary, item_barcode_code: barcodeCode, created_by: auth.actorId },
        { transaction },
      );
    });

    return this.getDetail(auth.businessId, id);
  }

  async removeBarcode(auth: BusinessAuthUser, id: string, barcodeId: string) {
    await this.sequelize.transaction(async (transaction) => {
      const barcode = await this.barcodeModel.findOne({ where: { business_id: auth.businessId, item_master_id: id, id: barcodeId }, transaction });

      if (!barcode) throw new NotFoundException({ message: 'Barcode not found', details: { code: 'BARCODE_NOT_FOUND' } });
      await barcode.destroy({ transaction });

      // Keep one primary barcode while the item has any.
      if (barcode.is_primary) {
        const next = await this.barcodeModel.findOne({ where: { business_id: auth.businessId, item_master_id: id }, order: [['item_barcode_code', 'ASC']], transaction });

        if (next) await next.update({ is_primary: true }, { transaction });
      }
    });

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

    const item = await this.itemModel.findOne({ where: { business_id: businessId, item_master_product_code: value.toUpperCase() } });

    if (item) return { match: 'product_code', item: item.toJSON(), lot: null };

    throw new NotFoundException({ message: `No item or lot for "${value}"`, details: { code: 'CODE_NOT_FOUND' } });
  }

  // ------------------------------------------------------------------ variants / structure

  /**
   * Hybrid mother–child products (SRD 5.03-5.04): each variant is its own stock item (own barcodes, lots, prices)
   * that inherits the mother's classification, unit, GST and tracking flags.
   */
  async createVariants(auth: BusinessAuthUser, id: string, dto: CreateVariantsDto) {
    await this.sequelize.transaction(async (transaction) => {
      const mother = await this.get(auth.businessId, id, transaction, true);

      if (mother.item_structure === 'hybrid_child') throw bad('A variant cannot have variants', 'ITEM_STRUCTURE_INVALID');
      if (mother.item_structure === 'club_master') throw bad('A club master cannot have variants', 'ITEM_STRUCTURE_INVALID');
      if (mother.item_structure === 'bundle') throw bad('A hybrid (bundle) item cannot have variants', 'ITEM_STRUCTURE_INVALID');

      const base = mother.toJSON();

      for (const v of dto.variants) {
        const code = await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_master', 'item_master_code', auth.businessId);
        const name = v.item_name ?? `${base.item_name} ${Object.values(v.variant_attributes).join(' ')}`.trim();
        const sku = v.item_master_product_code?.trim().toUpperCase() || (await this.generateSku(auth.businessId, name, base.item_category_id, transaction));

        await this.assertSkuFree(auth.businessId, sku, null, transaction);

        const child = await this.itemModel.create(
          {
            business_id: auth.businessId,
            item_master_code: code,
            item_name: name,
            item_print_name: base.item_print_name,
            item_master_product_code: sku,
            item_unit_id: base.item_unit_id,
            item_size: base.item_size,
            item_size_unit_id: base.item_size_unit_id,
            item_type_id: base.item_type_id,
            item_category_id: base.item_category_id,
            item_group_id: base.item_group_id,
            item_sub_group_id: base.item_sub_group_id,
            item_brand_id: base.item_brand_id,
            item_hsn_id: base.item_hsn_id,
            item_tax_master_id: base.item_tax_master_id,
            item_gst_treatment: base.item_gst_treatment,
            item_case_size: base.item_case_size,
            item_case_unit_id: base.item_case_unit_id,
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

        for (const [i, barcode] of (v.barcodes ?? []).entries()) await this.insertBarcode(auth, child.id, barcode, i === 0, transaction);
      }

      if (mother.item_structure !== 'hybrid_mother') await mother.update({ item_structure: 'hybrid_mother', updated_by: auth.actorId }, { transaction });
    });

    return this.structure(auth.businessId, id);
  }

  /** Mother with its variants, a club master with its members, or a bundle with its components, each with on-hand stock. */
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

    return {
      item: item.toJSON(),
      mother_item_master_id: motherId,
      variants,
      club_members: members,
      bundle_components: item.item_structure === 'bundle' ? await this.bundleLines(businessId, id) : [],
    };
  }

  // ------------------------------------------------------------------ rules

  /** Field-level rules shared by create and update. `current` is null on create. */
  private async validate(businessId: string, current: ItemMasterModel | null, fields: ItemFields, transaction: Transaction) {
    const merged = { ...(current?.toJSON() ?? {}), ...fields } as ItemFields;

    await this.assertTree(businessId, merged, transaction);

    // "Tax Exempt" and the other non-taxable treatments need a 0% slab, or bills would charge GST.
    if (fields.item_gst_treatment !== undefined || fields.item_tax_master_id !== undefined) {
      const [slab] = await this.sequelize.query<{ item_tax_rate: string; item_cess_rate: string | null; is_active: boolean }>(
        'SELECT item_tax_rate, item_cess_rate, is_active FROM inventorymgmt.item_tax_master WHERE business_id = $1 AND id = $2',
        { bind: [businessId, merged.item_tax_master_id], type: QueryTypes.SELECT, transaction },
      );

      if (!slab) throw bad('GST slab not found', 'TAX_NOT_FOUND', { field: 'item_tax_master_id' });
      if (fields.item_tax_master_id !== undefined && !slab.is_active) throw bad('GST slab is inactive', 'INACTIVE_REFERENCE', { field: 'item_tax_master_id' });
      if ((merged.item_gst_treatment ?? 'taxable') !== 'taxable' && (!D(slab.item_tax_rate).isZero() || !D(slab.item_cess_rate ?? 0).isZero())) {
        throw bad(`A ${merged.item_gst_treatment} item needs a 0% GST slab`, 'GST_TREATMENT_MISMATCH', { field: 'item_tax_master_id' });
      }
    }

    // E-invoice and e-way bill need an HSN of at least 4 digits on every item.
    if ((fields.item_hsn_id !== undefined || !current) && (await this.einvoiceEnabled(businessId, transaction))) {
      if (!merged.item_hsn_id) throw bad('HSN code is mandatory: e-invoicing is enabled for this business', 'HSN_REQUIRED', { field: 'item_hsn' });

      const [row] = await this.sequelize.query<{ item_hsn: string }>('SELECT item_hsn FROM inventorymgmt.item_hsn WHERE business_id = $1 AND id = $2', {
        bind: [businessId, merged.item_hsn_id],
        type: QueryTypes.SELECT,
        transaction,
      });

      if (row && row.item_hsn.length < 4) throw bad('E-invoices need an HSN code of at least 4 digits', 'HSN_TOO_SHORT', { field: 'item_hsn' });
    }

    for (const field of ['item_size', 'item_case_size', 'item_default_mrp', 'item_default_sales_rate'] as const) {
      if (fields[field] !== undefined && fields[field] !== null && D(fields[field]!).isNegative()) throw bad(`${field} cannot be negative`, 'INVALID_AMOUNT', { field });
    }
    if (merged.item_default_mrp && merged.item_default_sales_rate && D(merged.item_default_sales_rate).gt(merged.item_default_mrp)) {
      throw bad('Default sale rate cannot be above the MRP', 'ABOVE_MRP', { field: 'item_default_sales_rate' });
    }
  }

  private trackingFlags(type: ItemTrackingType | undefined): ItemFields {
    if (type === 'advanced') return { item_is_batch_tracked: true, item_is_expiry_tracked: true };
    if (type === 'simple') return { item_is_batch_tracked: false, item_is_expiry_tracked: false };
    if (type === 'hybrid') return { item_is_batch_tracked: false, item_is_expiry_tracked: false, item_is_serial_tracked: false };

    return {};
  }

  /** A bundle holds no stock: only a plain item that was never stocked, and is not grouped or clubbed, can become one. */
  private async assertCanBecomeBundle(businessId: string, item: ItemMasterModel, transaction: Transaction) {
    if (item.item_structure !== 'simple') throw bad(`A ${item.item_structure} item cannot become a hybrid (bundle) item`, 'ITEM_STRUCTURE_INVALID');

    const [use] = await this.sequelize.query<{ lots: boolean; clubbed: boolean; component: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM inventorymgmt.item_child_barcode WHERE business_id = $1 AND item_master_id = $2) AS lots,
              EXISTS (SELECT 1 FROM inventorymgmt.item_club_member WHERE business_id = $1 AND member_item_id = $2) AS clubbed,
              EXISTS (SELECT 1 FROM inventorymgmt.item_bundle_component WHERE business_id = $1 AND component_item_master_id = $2) AS component`,
      { bind: [businessId, item.id], type: QueryTypes.SELECT, transaction },
    );

    if (use.lots) throw bad('This item already has stock lots; create a new item for the bundle', 'ITEM_HAS_STOCK');
    if (use.clubbed) throw bad('This item belongs to a product club', 'ITEM_STRUCTURE_INVALID');
    if (use.component) throw bad('This item is a component of another bundle', 'ITEM_STRUCTURE_INVALID');
  }

  private async replaceBundle(auth: BusinessAuthUser, bundle: ItemMasterModel, components: BundleComponentDto[], transaction: Transaction) {
    const ids = components.map((c) => c.component_item_master_id);

    if (new Set(ids).size !== ids.length) throw bad('A component is listed twice', 'BUNDLE_INVALID', { field: 'bundle_components' });
    if (ids.includes(bundle.id)) throw bad('A bundle cannot contain itself', 'BUNDLE_INVALID', { field: 'bundle_components' });

    const rows = await this.sequelize.query<{ id: string; item_name: string; item_structure: ItemStructure; is_active: boolean; is_stock_tracked: boolean }>(
      `SELECT im.id, im.item_name, im.item_structure, im.is_active, it.is_stock_tracked
         FROM inventorymgmt.item_master im JOIN inventorymgmt.item_type it ON it.business_id = im.business_id AND it.id = im.item_type_id
        WHERE im.business_id = $1 AND im.id = ANY($2::uuid[])`,
      { bind: [auth.businessId, ids], type: QueryTypes.SELECT, transaction },
    );
    const byId = new Map(rows.map((r) => [r.id, r]));

    for (const [i, c] of components.entries()) {
      const item = byId.get(c.component_item_master_id);

      if (!item) throw bad(`Component ${i + 1}: item not found`, 'ITEM_NOT_FOUND', { field: 'bundle_components', line: i + 1 });
      if (NOT_A_COMPONENT.includes(item.item_structure)) {
        throw bad(`Component ${i + 1}: ${item.item_name} is a ${item.item_structure} item and holds no stock of its own`, 'BUNDLE_INVALID', { field: 'bundle_components', line: i + 1 });
      }
      if (!item.is_active) throw bad(`Component ${i + 1}: ${item.item_name} is inactive`, 'INACTIVE_REFERENCE', { field: 'bundle_components', line: i + 1 });
      if (D(c.component_qty).lte(0)) throw bad(`Component ${i + 1}: quantity must be greater than zero`, 'INVALID_QTY', { field: 'bundle_components', line: i + 1 });
    }

    await this.bundleModel.destroy({ where: { business_id: auth.businessId, bundle_item_master_id: bundle.id }, transaction });
    await this.bundleModel.bulkCreate(
      components.map((c, i) => ({
        business_id: auth.businessId,
        bundle_item_master_id: bundle.id,
        component_item_master_id: c.component_item_master_id,
        component_qty: qty(c.component_qty),
        sort_order: i + 1,
        created_by: auth.actorId,
      })),
      { transaction },
    );
  }

  /** "Item Master Parent Product": makes `item` a variant of `parentId`; the parent becomes a variant mother. */
  private async linkParent(auth: BusinessAuthUser, item: ItemMasterModel, parentId: string, attributes: Record<string, string> | null, transaction: Transaction) {
    if (parentId === item.id) throw bad('An item cannot be its own parent', 'ITEM_STRUCTURE_INVALID', { field: 'parent_item_master_id' });
    if (!['simple', 'hybrid_child'].includes(item.item_structure)) {
      throw bad(`A ${item.item_structure} item cannot be a variant`, 'ITEM_STRUCTURE_INVALID', { field: 'parent_item_master_id' });
    }

    const parent = await this.get(auth.businessId, parentId, transaction, true);

    if (!['simple', 'hybrid_mother'].includes(parent.item_structure)) {
      throw bad(`${parent.item_name} is a ${parent.item_structure} item and cannot be a parent product`, 'ITEM_STRUCTURE_INVALID', { field: 'parent_item_master_id' });
    }

    const previous = item.parent_item_master_id;

    await item.update({ parent_item_master_id: parent.id, item_structure: 'hybrid_child', variant_attributes: attributes, updated_by: auth.actorId }, { transaction });
    if (parent.item_structure !== 'hybrid_mother') await parent.update({ item_structure: 'hybrid_mother', updated_by: auth.actorId }, { transaction });
    if (previous && previous !== parent.id) await this.demoteIfChildless(auth.businessId, previous, transaction);
  }

  private async unlinkParent(auth: BusinessAuthUser, item: ItemMasterModel, transaction: Transaction) {
    const previous = item.parent_item_master_id;

    if (!previous) return;
    await item.update({ parent_item_master_id: null, item_structure: 'simple', variant_attributes: null, updated_by: auth.actorId }, { transaction });
    await this.demoteIfChildless(auth.businessId, previous, transaction);
  }

  private async demoteIfChildless(businessId: string, motherId: string, transaction: Transaction) {
    await this.sequelize.query(
      `UPDATE inventorymgmt.item_master m SET item_structure = 'simple', updated_at = now()
        WHERE m.business_id = $1 AND m.id = $2 AND m.item_structure = 'hybrid_mother'
          AND NOT EXISTS (SELECT 1 FROM inventorymgmt.item_master c WHERE c.business_id = m.business_id AND c.parent_item_master_id = m.id)`,
      { bind: [businessId, motherId], transaction },
    );
  }

  /** Group must sit in its category and sub group in its group. */
  private async assertTree(
    businessId: string,
    item: Pick<Partial<IItemMaster>, 'item_category_id' | 'item_group_id' | 'item_sub_group_id'>,
    transaction: Transaction,
    field = '',
  ) {
    const check = async (sql: string, bind: unknown[], message: string) => {
      const [row] = await this.sequelize.query<{ ok: boolean }>(sql, { bind, type: QueryTypes.SELECT, transaction });

      if (!row?.ok) throw bad(message, 'ITEM_TREE_MISMATCH', field ? { field } : {});
    };

    if (item.item_group_id) {
      await check(
        'SELECT item_category_id IS NOT DISTINCT FROM $3::uuid OR $3::uuid IS NULL AS ok FROM inventorymgmt.item_group WHERE business_id = $1 AND id = $2',
        [businessId, item.item_group_id, item.item_category_id ?? null],
        'Item group does not belong to the item category',
      );
    }
    if (item.item_sub_group_id) {
      if (!item.item_group_id) throw bad('item_group_id is required with a sub group', 'ITEM_TREE_MISMATCH', field ? { field } : {});
      await check(
        'SELECT item_group_id = $3::uuid AS ok FROM inventorymgmt.item_sub_group WHERE business_id = $1 AND id = $2',
        [businessId, item.item_sub_group_id, item.item_group_id],
        'Item sub group does not belong to the item group',
      );
    }
  }

  private async replaceCategoryLinks(auth: BusinessAuthUser, itemId: string, links: ItemCategoryLinkDto[], transaction: Transaction) {
    const seen = new Set<string>();

    for (const link of links) {
      const key = [link.item_category_id, link.item_group_id ?? '', link.item_sub_group_id ?? ''].join('|');

      if (seen.has(key)) throw bad('A secondary category is listed twice', 'DUPLICATE_CATEGORY_LINK', { field: 'secondary_categories' });
      seen.add(key);
      await this.assertTree(auth.businessId, link, transaction, 'secondary_categories');
    }

    await this.linkModel.destroy({ where: { business_id: auth.businessId, item_master_id: itemId }, transaction });
    if (links.length) {
      await this.linkModel.bulkCreate(
        links.map((l, i) => ({
          business_id: auth.businessId,
          item_master_id: itemId,
          item_category_id: l.item_category_id,
          item_group_id: l.item_group_id ?? null,
          item_sub_group_id: l.item_sub_group_id ?? null,
          sort_order: i + 1,
          created_by: auth.actorId,
        })),
        { transaction },
      );
    }
  }

  /** HSN typed on the item form: validated, then found in (or added to) the business HSN master. */
  private async resolveHsn(auth: BusinessAuthUser, code: string, taxMasterId: string | undefined, transaction: Transaction): Promise<string> {
    const hsn = parseHsn(code);

    if (!hsn) throw bad(`"${code}" is not a valid HSN / SAC code`, 'HSN_INVALID', { field: 'item_hsn' });

    const [existing] = await this.sequelize.query<{ id: string; is_active: boolean }>('SELECT id, is_active FROM inventorymgmt.item_hsn WHERE business_id = $1 AND item_hsn = $2', {
      bind: [auth.businessId, hsn.code],
      type: QueryTypes.SELECT,
      transaction,
    });

    if (existing) {
      if (!existing.is_active) throw bad(`HSN ${hsn.code} is inactive in the HSN master`, 'INACTIVE_REFERENCE', { field: 'item_hsn' });

      return existing.id;
    }

    const [created] = await this.sequelize.query<{ id: string }>(
      `INSERT INTO inventorymgmt.item_hsn (business_id, item_hsn_code, item_hsn, item_hsn_desc, item_hsn_type, item_tax_master_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      {
        bind: [
          auth.businessId,
          await nextBusinessCode(this.sequelize, transaction, 'inventorymgmt.item_hsn', 'item_hsn_code', auth.businessId),
          hsn.code,
          hsn.chapter_title,
          hsn.kind === 'SAC' ? 'service' : 'goods',
          taxMasterId ?? null,
          auth.actorId,
        ],
        type: QueryTypes.SELECT,
        transaction,
      },
    );

    return created.id;
  }

  private async einvoiceEnabled(businessId: string, transaction?: Transaction): Promise<boolean> {
    const [row] = await this.sequelize.query<{ on: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM mastercreations.gst_registration WHERE business_id = $1 AND is_active AND einvoice_enabled) AS on',
      { bind: [businessId], type: QueryTypes.SELECT, transaction },
    );

    return !!row?.on;
  }

  /** SKU from the category's main word, the item's first word and the next free number: OIL-FOR-001. */
  private async generateSku(businessId: string, itemName: string, categoryId: string | null, transaction?: Transaction): Promise<string> {
    let categoryName = '';

    if (categoryId) {
      const [row] = await this.sequelize.query<{ item_category_name: string }>('SELECT item_category_name FROM inventorymgmt.item_category WHERE business_id = $1 AND id = $2', {
        bind: [businessId, categoryId],
        type: QueryTypes.SELECT,
        transaction,
      });

      categoryName = row?.item_category_name ?? '';
    }

    const word = (text: string, pick: 'first' | 'last') => {
      const words = text
        .toUpperCase()
        .split(/[^A-Z0-9]+/)
        .filter((w) => w.length >= 3 && !/^\d/.test(w) && !['AND', 'THE', 'FOR', 'WITH'].includes(w));
      const w = pick === 'first' ? words[0] : words[words.length - 1];

      return w ? w.replace(/S$/, '').padEnd(3, 'X').slice(0, 3) : '';
    };
    const prefix = `${word(categoryName, 'last') || 'ITM'}-${word(itemName, 'first') || 'GEN'}`;
    const [{ last }] = await this.sequelize.query<{ last: number | null }>(
      `SELECT max(substring(item_master_product_code FROM '-([0-9]+)$')::int) AS last FROM inventorymgmt.item_master
        WHERE business_id = $1 AND item_master_product_code ~ ('^' || $2 || '-[0-9]+$')`,
      { bind: [businessId, prefix], type: QueryTypes.SELECT, transaction },
    );

    return `${prefix}-${String((last ?? 0) + 1).padStart(3, '0')}`;
  }

  private async assertSkuFree(businessId: string, sku: string, exceptId: string | null, transaction: Transaction) {
    const [taken] = await this.sequelize.query<{ id: string; item_name: string }>(
      'SELECT id, item_name FROM inventorymgmt.item_master WHERE business_id = $1 AND item_master_product_code = $2 AND id IS DISTINCT FROM $3::uuid',
      { bind: [businessId, sku, exceptId], type: QueryTypes.SELECT, transaction },
    );

    if (taken) {
      throw new ConflictException({ message: `SKU ${sku} is already used by ${taken.item_name}`, details: { code: 'SKU_TAKEN', field: 'item_master_product_code', item_master_id: taken.id } });
    }
  }

  /** Which item a code already identifies (manufacturer barcode or lot barcode), if any. */
  private async barcodeOwner(businessId: string, code: string, transaction?: Transaction) {
    const [row] = await this.sequelize.query<{ item_master_id: string; item_name: string; kind: string }>(
      `SELECT b.item_master_id, im.item_name, 'item_barcode' AS kind FROM inventorymgmt.item_barcode b
         JOIN inventorymgmt.item_master im ON im.business_id = b.business_id AND im.id = b.item_master_id
        WHERE b.business_id = $1 AND b.item_barcode = $2
       UNION ALL
       SELECT c.item_master_id, im.item_name, 'child_barcode' FROM inventorymgmt.item_child_barcode c
         JOIN inventorymgmt.item_master im ON im.business_id = c.business_id AND im.id = c.item_master_id
        WHERE c.business_id = $1 AND c.item_child_barcode = $2
       LIMIT 1`,
      { bind: [businessId, code], type: QueryTypes.SELECT, transaction },
    );

    return row ?? null;
  }

  private async insertBarcode(auth: BusinessAuthUser, itemId: string, code: string, primary: boolean, transaction: Transaction) {
    const check = checkBarcode(code);

    if (check.check_digit_valid === false) {
      throw bad(`${code} is not a valid ${check.symbology}: wrong check digit (mistyped?)`, 'BARCODE_CHECK_DIGIT', { field: 'barcodes', item_barcode: code });
    }

    const owner = await this.barcodeOwner(auth.businessId, code, transaction);

    if (owner) {
      throw new ConflictException({
        message: `Barcode ${code} already belongs to ${owner.item_name}`,
        details: { code: 'BARCODE_TAKEN', field: 'barcodes', item_barcode: code, item_master_id: owner.item_master_id },
      });
    }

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

  // ------------------------------------------------------------------ read helpers

  private bundleLines(businessId: string, bundleId: string) {
    return this.sequelize.query(
      `SELECT bc.id, bc.component_item_master_id, im.item_name, im.item_master_product_code, u.item_unit_name, bc.component_qty, bc.sort_order,
              COALESCE((SELECT sum(r.item_qty) FROM inventorymgmt.stock_register r WHERE r.business_id = bc.business_id AND r.item_master_id = bc.component_item_master_id), 0) AS on_hand
         FROM inventorymgmt.item_bundle_component bc
         JOIN inventorymgmt.item_master im ON im.business_id = bc.business_id AND im.id = bc.component_item_master_id
         JOIN inventorymgmt.item_unit u ON u.business_id = im.business_id AND u.id = im.item_unit_id
        WHERE bc.business_id = $1 AND bc.bundle_item_master_id = $2 ORDER BY bc.sort_order`,
      { bind: [businessId, bundleId], type: QueryTypes.SELECT },
    );
  }

  /** On hand by location ("1,240 Units in WH"); for a bundle, how many can be made from component stock. */
  private async stockByLocation(businessId: string, itemId: string, structure: ItemStructure) {
    const locations =
      structure === 'bundle'
        ? await this.sequelize.query<{ location_master_id: string; location_name: string; on_hand: string }>(
            `SELECT l.id AS location_master_id, l.location_name,
                    min(floor(COALESCE(s.qty, 0) / bc.component_qty))::numeric(18, 3) AS on_hand
               FROM inventorymgmt.item_bundle_component bc
              CROSS JOIN mastercreations.location_master l
               LEFT JOIN LATERAL (SELECT sum(r.item_qty) AS qty FROM inventorymgmt.stock_register r
                                   WHERE r.business_id = bc.business_id AND r.location_master_id = l.id AND r.item_master_id = bc.component_item_master_id) s ON true
              WHERE bc.business_id = $1 AND bc.bundle_item_master_id = $2 AND l.business_id = $1
              GROUP BY l.id, l.location_name HAVING min(floor(COALESCE(s.qty, 0) / bc.component_qty)) > 0 ORDER BY l.location_name`,
            { bind: [businessId, itemId], type: QueryTypes.SELECT },
          )
        : await this.sequelize.query<{ location_master_id: string; location_name: string; on_hand: string }>(
            `SELECT r.location_master_id, l.location_name, sum(r.item_qty)::numeric(18, 3) AS on_hand, max(r.last_movement_at) AS last_movement_at
               FROM inventorymgmt.stock_register r
               JOIN mastercreations.location_master l ON l.business_id = r.business_id AND l.id = r.location_master_id
              WHERE r.business_id = $1 AND r.item_master_id = $2
              GROUP BY r.location_master_id, l.location_name HAVING sum(r.item_qty) <> 0 ORDER BY l.location_name`,
            { bind: [businessId, itemId], type: QueryTypes.SELECT },
          );

    return { total_on_hand: locations.reduce((sum, l) => sum.plus(l.on_hand), D(0)).toFixed(3), is_buildable_quantity: structure === 'bundle', locations };
  }

  /** Owners / employees by id: name plus role line ("Rajesh Sharma", "CFO / Admin") and employee code. */
  private async actors(businessId: string, ids: (string | null)[]) {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];

    if (!wanted.length) return new Map<string, { id: string; name: string; kind: string; code: number | null; designation: string | null }>();

    const rows = await this.sequelize.query<{ id: string; name: string; kind: string; code: number | null; designation: string | null }>(
      `SELECT id, trim(first_name || ' ' || coalesce(last_name, '')) AS name, 'owner' AS kind, NULL::int AS code, 'Owner' AS designation
         FROM mastercreations.owner_master WHERE id = ANY($2::uuid[])
       UNION ALL
       SELECT id, trim(first_name || ' ' || coalesce(last_name, '')), 'employee', employee_master_code, designation
         FROM mastercreations.employee_master WHERE business_id = $1 AND id = ANY($2::uuid[])`,
      { bind: [businessId, wanted], type: QueryTypes.SELECT },
    );

    return new Map(rows.map((r) => [r.id, r]));
  }

  imageView(img: ItemMasterImageModel) {
    const { storage_key, ...rest } = img.toJSON();

    return { ...rest, url: this.storage.url(storage_key), is_square: !!img.width_px && img.width_px === img.height_px };
  }
}
