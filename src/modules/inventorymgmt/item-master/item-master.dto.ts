import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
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

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const BARCODE = /^[0-9A-Za-z\-.]{4,64}$/;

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

  @ApiPropertyOptional({ example: 'PG-800', description: 'SKU / product code, unique when set' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  item_master_product_code?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_unit_id!: string;

  @ApiPropertyOptional({ example: '800', description: 'Pack size in the item unit' })
  @IsOptional()
  @IsNumberString()
  item_size?: string;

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

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_hsn_id?: string;

  @ApiProperty({ format: 'uuid', description: 'GST slab (item_tax_master)' })
  @IsUUID()
  item_tax_master_id!: string;

  @ApiPropertyOptional({ example: '24', description: 'Units per case' })
  @IsOptional()
  @IsNumberString()
  item_case_size?: string;

  @ApiPropertyOptional({ example: 'A-3', description: 'Shelf / rack label' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  item_shelf?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  item_desc?: string;

  @ApiPropertyOptional({ example: '100.00', description: 'Suggested MRP for new lots' })
  @IsOptional()
  @IsNumberString()
  item_default_mrp?: string;

  @ApiPropertyOptional({ example: '95.00', description: 'Suggested sale rate for new lots' })
  @IsOptional()
  @IsNumberString()
  item_default_sales_rate?: string;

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
  @ApiPropertyOptional({ description: 'Name, print name, alias or product code' })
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
