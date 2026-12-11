import { Column, DataType, Default, Model, PrimaryKey, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  IItemBarcode,
  IItemBarcodeCreation,
  IItemBundleComponent,
  IItemBundleComponentCreation,
  IItemMaster,
  IItemMasterCategoryLink,
  IItemMasterCategoryLinkCreation,
  IItemMasterCreation,
  IItemMasterImage,
  IItemMasterImageCreation,
  IItemMasterIngredient,
  ItemGstTreatment,
  ItemImageView,
  ItemStructure,
} from './item-master.interface';

/** inventorymgmt.item_master â€” a stock item (client ItemMaster). */
@Table({ schema: 'inventorymgmt', tableName: 'item_master', version: true })
export class ItemMasterModel extends BusinessBaseModel<IItemMaster, IItemMasterCreation> implements IItemMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_name: string;

  @Column(DataType.TEXT)
  declare item_print_name: string | null;

  @Column(DataType.TEXT)
  declare item_alias: string | null;

  @Column(DataType.STRING(40))
  declare item_master_product_code: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_unit_id: string;

  @Column(DataType.DECIMAL(18, 3))
  declare item_size: string | null;

  @Column(DataType.UUID)
  declare item_size_unit_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_type_id: string;

  @Column(DataType.UUID)
  declare item_category_id: string | null;

  @Column(DataType.UUID)
  declare item_group_id: string | null;

  @Column(DataType.UUID)
  declare item_sub_group_id: string | null;

  @Column(DataType.UUID)
  declare item_brand_id: string | null;

  @Column(DataType.UUID)
  declare item_hsn_id: string | null;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_tax_master_id: string;

  @Column(DataType.DECIMAL(18, 3))
  declare item_case_size: string | null;

  @Column(DataType.UUID)
  declare item_case_unit_id: string | null;

  @Default('taxable')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_gst_treatment: ItemGstTreatment;

  @Column(DataType.STRING(30))
  declare item_shelf: string | null;

  @Column(DataType.STRING(6))
  declare item_plu_code: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare item_is_quick_pick: boolean;

  @Column(DataType.STRING(40))
  declare item_quick_pick_group: string | null;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_quick_pick_sort: number;

  @Column(DataType.TEXT)
  declare item_desc: string | null;

  @Column(DataType.TEXT)
  declare item_ingredients_text: string | null;

  @Column(DataType.JSONB)
  declare item_nutrition: Record<string, string> | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_default_mrp: string | null;

  @Column(DataType.DECIMAL(18, 2))
  declare item_default_sales_rate: string | null;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare item_is_batch_tracked: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare item_is_expiry_tracked: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare item_is_serial_tracked: boolean;

  @Default('simple')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_structure: ItemStructure;

  @Column(DataType.UUID)
  declare parent_item_master_id: string | null;

  @Column(DataType.JSONB)
  declare variant_attributes: Record<string, string> | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}

/** inventorymgmt.item_barcode â€” manufacturer / EAN barcodes of an item; one item per barcode. */
@Table({ schema: 'inventorymgmt', tableName: 'item_barcode', version: true })
export class ItemBarcodeModel extends BusinessBaseModel<IItemBarcode, IItemBarcodeCreation> implements IItemBarcode {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_barcode_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.STRING(64), allowNull: false })
  declare item_barcode: string;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_primary: boolean;

  declare version: number;
}

/** inventorymgmt.item_master_ingredient â€” ingredients of an item in label order. */
@Table({ schema: 'inventorymgmt', tableName: 'item_master_ingredient', timestamps: false })
export class ItemMasterIngredientModel extends Model<IItemMasterIngredient> implements IItemMasterIngredient {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare item_master_id: string;

  @PrimaryKey
  @Column(DataType.UUID)
  declare item_ingredients_master_id: string;

  @Default(0)
  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare sort_order: number;

  @Column(DataType.DECIMAL(7, 4))
  declare content_pct: string | null;
}

/** inventorymgmt.item_master_category_link — secondary category trees of an item. */
@Table({ schema: 'inventorymgmt', tableName: 'item_master_category_link' })
export class ItemMasterCategoryLinkModel
  extends BusinessBaseModel<IItemMasterCategoryLink, IItemMasterCategoryLinkCreation>
  implements IItemMasterCategoryLink
{
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_category_id: string;

  @Column(DataType.UUID)
  declare item_group_id: string | null;

  @Column(DataType.UUID)
  declare item_sub_group_id: string | null;

  @Default(0)
  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare sort_order: number;
}

/** inventorymgmt.item_master_image — pack shots of an item. */
@Table({ schema: 'inventorymgmt', tableName: 'item_master_image' })
export class ItemMasterImageModel extends BusinessBaseModel<IItemMasterImage, IItemMasterImageCreation> implements IItemMasterImage {
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Default('front')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare image_view: ItemImageView;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_primary: boolean;

  @Default(0)
  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare sort_order: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare storage_key: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare file_name: string;

  @Column({ type: DataType.STRING(40), allowNull: false })
  declare mime_type: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare file_size: number;

  @Column(DataType.INTEGER)
  declare width_px: number | null;

  @Column(DataType.INTEGER)
  declare height_px: number | null;
}

/** inventorymgmt.item_bundle_component — components of a bundle ("Hybrid Item"). */
@Table({ schema: 'inventorymgmt', tableName: 'item_bundle_component' })
export class ItemBundleComponentModel extends BusinessBaseModel<IItemBundleComponent, IItemBundleComponentCreation> implements IItemBundleComponent {
  @Column({ type: DataType.UUID, allowNull: false })
  declare bundle_item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare component_item_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: false })
  declare component_qty: string;

  @Default(0)
  @Column({ type: DataType.SMALLINT, allowNull: false })
  declare sort_order: number;
}
