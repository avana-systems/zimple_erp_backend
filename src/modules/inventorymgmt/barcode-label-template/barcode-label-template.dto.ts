import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { PrintPriceTagsDto } from '../price-tags-printing/price-tags-printing.dto';

export const LABEL_FIELDS = ['item_name', 'item_print_name', 'item_size', 'unit', 'child_barcode', 'item_barcode', 'item_mrp', 'item_sale_rate', 'item_discount_rate', 'batch_no', 'expiry_date', 'business_name', 'text'] as const;

/** One element placed on the label. */
export class LabelElementDto {
  @ApiProperty({ enum: LABEL_FIELDS }) @IsIn(LABEL_FIELDS) field!: string;
  @ApiProperty({ example: 2, description: 'mm from left' }) @IsNumberString() x!: string;
  @ApiProperty({ example: 3, description: 'mm from top' }) @IsNumberString() y!: string;
  @ApiPropertyOptional({ example: 8, description: 'Font size (pt)' }) @IsOptional() @IsInt() @Min(4) @Max(72) font_size?: number;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() bold?: boolean;
  @ApiPropertyOptional({ default: false, description: 'Render this field as the barcode image' }) @IsOptional() @IsBoolean() as_barcode?: boolean;
  @ApiPropertyOptional({ example: 'MRP ₹', description: 'Prefix, or the literal for field = text' }) @IsOptional() @IsString() @MaxLength(60) prefix?: string;
}

/** Barcode label template (SRD 5.13). */
export class CreateLabelTemplateDto {
  @ApiProperty({ example: '38x25 shelf label' }) @IsString() @IsNotEmpty() @MaxLength(80) template_name!: string;
  @ApiProperty({ example: '38' }) @IsNumberString() label_width_mm!: string;
  @ApiProperty({ example: '25' }) @IsNumberString() label_height_mm!: string;
  @ApiPropertyOptional({ example: 2, default: 1 }) @IsOptional() @IsInt() @Min(1) @Max(10) columns_per_row?: number;
  @ApiPropertyOptional({ example: '2' }) @IsOptional() @IsNumberString() gap_mm?: string;
  @ApiPropertyOptional({ enum: ['code128', 'ean13', 'ean8', 'qr', 'code39'], default: 'code128' }) @IsOptional() @IsIn(['code128', 'ean13', 'ean8', 'qr', 'code39']) barcode_symbology?: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() is_default?: boolean;

  @ApiProperty({ type: [LabelElementDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LabelElementDto)
  elements!: LabelElementDto[];
}

export class UpdateLabelTemplateDto extends PartialType(CreateLabelTemplateDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

export class RenderLabelsDto extends PrintPriceTagsDto {}

