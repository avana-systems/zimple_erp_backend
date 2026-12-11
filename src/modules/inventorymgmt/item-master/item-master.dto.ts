import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsObject,
  ValidateNested,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ITEM_GST_TREATMENTS, ITEM_IMAGE_VIEWS, ITEM_STRUCTURES, ITEM_TRACKING_TYPES, ItemGstTreatment, ItemImageView, ItemStructure, ItemTrackingType } from './item-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const BARCODE = /^[0-9A-Za-z\-.]{4,64}$/;
const SKU = /^[A-Z0-9][A-Z0-9\-_/.]{0,39}$/;
const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const upperTrim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/** One component of a bundle ("Hybrid Item"). */
export class BundleComponentDto {
  @ApiProperty({ format: 'uuid', description: 'A stock item (not a bundle, variant mother or club master)' })
  @IsUUID()
  component_item_master_id!: string;

  @ApiProperty({ example: '2', description: 'Component units in one bundle' })
  @IsNumberString()
  component_qty!: string;
}

/** A secondary category tree ("Map Item to Another Category / Sub-Group"). */
export class ItemCategoryLinkDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_category_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Must belong to item_category_id' })
  @IsOptional()
  @IsUUID()
  item_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Must belong to item_group_id' })
  @IsOptional()
  @IsUUID()
  item_sub_group_id?: string;
}

/** Product / Item Master (client ItemMaster). */
export class CreateItemMasterDto {
  @ApiProperty({ example: 'Parle-G Biscuits 800g' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  item_name!: string;

  @ApiPropertyOptional({ example: 'PARLE-G 800G' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  item_print_name?: string;

  @ApiPropertyOptional({ example: 'glucose biscuit' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  item_alias?: string;

  @ApiPropertyOptional({ example: 'OIL-SUN-001', description: 'SKU, unique. Left out on create: generated (see GET /item-masters/sku-suggestion)' })
  @IsOptional()
  @Transform(upperTrim)
  @Matches(SKU, { message: 'item_master_product_code: up to 40 letters, digits, - _ / .' })
  item_master_product_code?: string;

  @ApiProperty({ format: 'uuid', description: 'Primary unit of measure (stock / billing unit, with its GST UQC)' })
  @IsUUID()
  item_unit_id!: string;

  @ApiPropertyOptional({ example: '1', description: 'Customer-visible size, in item_size_unit_id ("1 Litre")' })
  @IsOptional()
  @IsNumberString()
  item_size?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Unit of item_size (e.g. LTR)' })
  @IsOptional()
  @IsUUID()
  item_size_unit_id?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_type_id!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Must belong to item_category_id' })
  @IsOptional()
  @IsUUID()
  item_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Must belong to item_group_id' })
  @IsOptional()
  @IsUUID()
  item_sub_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_brand_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Business HSN master row; or send item_hsn' })
  @IsOptional()
  @IsUUID()
  item_hsn_id?: string;

  @ApiPropertyOptional({ example: '1512', description: 'HSN / SAC code as typed: validated, then found or added in the HSN master' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s+/g, '') : value))
  @Matches(/^\d{2,8}$/, { message: 'item_hsn must be 2-8 digits' })
  item_hsn?: string;

  @ApiProperty({ format: 'uuid', description: 'GST slab (item_tax_master)' })
  @IsUUID()
  item_tax_master_id!: string;

  @ApiPropertyOptional({ enum: ITEM_GST_TREATMENTS, default: 'taxable', description: '"Tax Exempt" = exempt; anything but taxable needs a 0% slab' })
  @IsOptional()
  @IsIn(ITEM_GST_TREATMENTS)
  item_gst_treatment?: ItemGstTreatment;

  @ApiPropertyOptional({ example: '15', description: 'Units per case / shipper ("15 Pouches / Box")' })
  @IsOptional()
  @IsNumberString()
  item_case_size?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Unit of the case (e.g. BOX)' })
  @IsOptional()
  @IsUUID()
  item_case_unit_id?: string;

  @ApiPropertyOptional({ example: 'A-3', description: 'Shelf / rack label' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  item_shelf?: string;

  @ApiPropertyOptional({ example: '14', description: 'PLU for loose items / weighing-scale labels (digits, unique; leading zeros dropped: scales pad PLUs)' })
  @IsOptional()
  @Matches(/^\d{1,6}$/)
  @Transform(({ value }) => (typeof value === 'string' && /^\d+$/.test(value.trim()) ? String(Number(value.trim())) : value))
  item_plu_code?: string;

  @ApiPropertyOptional({ description: 'Show as a tile on the POS fast-pick panel' })
  @IsOptional()
  @IsBoolean()
  item_is_quick_pick?: boolean;

  @ApiPropertyOptional({ example: 'Produce', description: 'Fast-pick tab' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  item_quick_pick_group?: string;

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  item_quick_pick_sort?: number;

  @ApiPropertyOptional({ description: 'Marketing description (e-commerce sync, quotes, purchase orders)' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  item_desc?: string;

  @ApiPropertyOptional({ example: 'Refined Sunflower Oil, Permitted Antioxidant (INS 319), Vitamin A, Vitamin D2', description: 'Ingredients & preservatives as printed on the pack' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  item_ingredients_text?: string;

  @ApiPropertyOptional({ example: { serving: '100 ml', energy_kcal: '900', fat_g: '100' }, description: 'Nutrition facts (values as text)' })
  @IsOptional()
  @IsObject()
  item_nutrition?: Record<string, string>;

  @ApiPropertyOptional({ example: '100.00', description: 'Suggested MRP for new lots' })
  @IsOptional()
  @IsNumberString()
  item_default_mrp?: string;

  @ApiPropertyOptional({ example: '95.00', description: 'Suggested sale rate for new lots' })
  @IsOptional()
  @IsNumberString()
  item_default_sales_rate?: string;

  @ApiPropertyOptional({
    enum: ITEM_TRACKING_TYPES,
    description: 'simple: quantity only; advanced: batch + expiry, sold FEFO; hybrid: bundle of bundle_components. Overrides the batch / expiry flags.',
  })
  @IsOptional()
  @IsIn(ITEM_TRACKING_TYPES)
  item_tracking_type?: ItemTrackingType;

  @ApiPropertyOptional({ type: [BundleComponentDto], description: 'Components of a hybrid (bundle) item; replaces the list on update' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BundleComponentDto)
  bundle_components?: BundleComponentDto[];

  @ApiPropertyOptional({ format: 'uuid', description: 'Parent product: groups this item as a variant (size / flavour) under it; null on update unlinks' })
  @IsOptional()
  @IsUUID()
  parent_item_master_id?: string | null;

  @ApiPropertyOptional({ example: { size: '1 L', pack: 'Pouch' }, description: 'What sets this variant apart from its siblings' })
  @IsOptional()
  @IsObject()
  variant_attributes?: Record<string, string>;

  @ApiPropertyOptional({ type: [ItemCategoryLinkDto], description: 'Secondary category trees; replaces the list on update' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ItemCategoryLinkDto)
  secondary_categories?: ItemCategoryLinkDto[];

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  item_is_batch_tracked?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Lots must carry an expiry date' })
  @IsOptional()
  @IsBoolean()
  item_is_expiry_tracked?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Every unit needs a serial number when stock moves' })
  @IsOptional()
  @IsBoolean()
  item_is_serial_tracked?: boolean;

  @ApiPropertyOptional({ type: [String], example: ['8901719110016'], description: 'Manufacturer / EAN barcodes; the first is primary' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @Matches(BARCODE, { each: true, message: 'each barcode must be 4-64 letters, digits, - or .' })
  barcodes?: string[];

  @ApiPropertyOptional({ type: [String], description: 'item_ingredients_master ids in label order' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  ingredient_ids?: string[];
}

export class UpdateItemMasterDto extends PartialType(OmitType(CreateItemMasterDto, ['barcodes'] as const)) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ example: 3, description: 'The version the form was loaded at; if someone saved since, 409 VERSION_CONFLICT' })
  @IsOptional()
  @IsInt()
  @Min(0)
  version?: number;
}

export class AddItemBarcodeDto {
  @ApiProperty({ example: '8901719110016' })
  @Matches(BARCODE, { message: 'barcode must be 4-64 letters, digits, - or .' })
  item_barcode!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

export class ItemMasterQueryDto {
  @ApiPropertyOptional({ description: 'Name, print name, alias, product code or barcode' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_brand_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}

/** One variant (hybrid child) of a mother product (SRD 5.03-5.04). */
export class ItemVariantDto {
  @ApiProperty({ example: { size: 'M', colour: 'Red' }, description: 'What makes this child different' })
  @IsObject()
  variant_attributes!: Record<string, string>;

  @ApiPropertyOptional({ example: 'Polo T-shirt Red M', description: 'Defaults to mother name + attribute values' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  item_name?: string;

  @ApiPropertyOptional({ example: 'POLO-R-M' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  item_master_product_code?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Matches(BARCODE, { each: true, message: 'each barcode must be 4-64 letters, digits, - or .' })
  barcodes?: string[];

  @ApiPropertyOptional({ example: '799.00' }) @IsOptional() @IsNumberString() item_default_mrp?: string;
  @ApiPropertyOptional({ example: '749.00' }) @IsOptional() @IsNumberString() item_default_sales_rate?: string;
}

export class CreateVariantsDto {
  @ApiProperty({ type: [ItemVariantDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ItemVariantDto)
  variants!: ItemVariantDto[];
}

export class SetBundleComponentsDto {
  @ApiProperty({ type: [BundleComponentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => BundleComponentDto)
  components!: BundleComponentDto[];
}

export const CATALOG_SORTS = ['name', 'code', 'recent', 'stock_desc', 'stock_asc'] as const;

/** Item Catalog side panel. */
export class ItemCatalogQueryDto {
  @ApiPropertyOptional({ description: 'Name, print name, alias, SKU, manufacturer barcode or lot barcode [F2]' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Primary or secondary category' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_sub_group_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_brand_id?: string;

  @ApiPropertyOptional({ enum: ITEM_TRACKING_TYPES })
  @IsOptional()
  @IsIn(ITEM_TRACKING_TYPES)
  tracking_type?: ItemTrackingType;

  @ApiPropertyOptional({ enum: ITEM_STRUCTURES })
  @IsOptional()
  @IsIn(ITEM_STRUCTURES)
  item_structure?: ItemStructure;

  @ApiPropertyOptional({ format: 'uuid', description: 'Stock at this location (warehouse / store); default all locations' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ description: 'true: only items with stock (bundles: buildable from stock); false: only without' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  in_stock?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  is_active?: boolean = true;

  @ApiPropertyOptional({ enum: CATALOG_SORTS, default: 'name' })
  @IsOptional()
  @IsIn(CATALOG_SORTS)
  sort?: (typeof CATALOG_SORTS)[number];

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}

export class ItemCatalogSummaryQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Count stock at this location only' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;
}

export class SkuSuggestionQueryDto {
  @ApiProperty({ example: 'Fortune Sunlite Refined Sunflower Oil 1L' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  item_name!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Category: its name gives the SKU prefix (Edible Oils: OIL)' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;
}

export class DuplicateItemDto {
  @ApiPropertyOptional({ default: false, description: '"Duplicate as Variant": the copy joins the same parent product (the source becomes the parent when it has none)' })
  @IsOptional()
  @IsBoolean()
  as_variant?: boolean;

  @ApiPropertyOptional({ example: 'Fortune Sunlite Refined Sunflower Oil 5L', description: 'Default: source name + " (Copy)"' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  item_name?: string;

  @ApiPropertyOptional({ example: 'OIL-SUN-005', description: 'Left out: generated' })
  @IsOptional()
  @Transform(upperTrim)
  @Matches(SKU, { message: 'item_master_product_code: up to 40 letters, digits, - _ / .' })
  item_master_product_code?: string;

  @ApiPropertyOptional({ example: { size: '5 L' } })
  @IsOptional()
  @IsObject()
  variant_attributes?: Record<string, string>;

  @ApiPropertyOptional({ example: '5' })
  @IsOptional()
  @IsNumberString()
  item_size?: string;

  @ApiPropertyOptional({ default: true, description: 'Copy the pack shots too' })
  @IsOptional()
  @IsBoolean()
  copy_images?: boolean;
}

export class GenerateBarcodeDto {
  @ApiPropertyOptional({ description: 'Make it the primary barcode (default: only when the item has none)' })
  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

/** Multipart fields sent with an image file. */
export class UploadItemImageDto {
  @ApiPropertyOptional({ enum: ITEM_IMAGE_VIEWS, default: 'front' })
  @IsOptional()
  @IsIn(ITEM_IMAGE_VIEWS)
  image_view?: ItemImageView;

  @ApiPropertyOptional({ description: 'Default true for the first image' })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  is_primary?: boolean;
}

export class UpdateItemImageDto {
  @ApiPropertyOptional({ enum: ITEM_IMAGE_VIEWS })
  @IsOptional()
  @IsIn(ITEM_IMAGE_VIEWS)
  image_view?: ItemImageView;

  @ApiPropertyOptional({ description: 'true makes it the primary image' })
  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  sort_order?: number;
}
