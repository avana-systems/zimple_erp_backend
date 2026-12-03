import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';

/** Purchase formula (SRD 4.11): derives sale rate / MRP of new lots from cost. */
export class CreatePurchaseFormulaDto {
  @ApiProperty({ example: 'Grocery 18% markup' }) @IsString() @IsNotEmpty() @MaxLength(80) formula_name!: string;
  @ApiPropertyOptional({ enum: ['purchase_rate', 'landed_cost', 'mrp'], default: 'landed_cost' }) @IsOptional() @IsIn(['purchase_rate', 'landed_cost', 'mrp']) basis?: string;
  @ApiPropertyOptional({ enum: ['markup_pct', 'markdown_pct', 'margin_pct'], default: 'markup_pct', description: 'markdown_pct is usually used with basis = mrp' })
  @IsOptional()
  @IsIn(['markup_pct', 'markdown_pct', 'margin_pct'])
  sale_rate_operation?: string;
  @ApiProperty({ example: '18' }) @IsNumberString() sale_rate_value!: string;
  @ApiPropertyOptional({ enum: ['markup_pct'], description: 'Derive MRP when the bill has none' }) @IsOptional() @IsIn(['markup_pct']) mrp_operation?: string;
  @ApiPropertyOptional({ example: '30' }) @IsOptional() @IsNumberString() mrp_value?: string;
  @ApiPropertyOptional({ enum: ['none', 'nearest_1', 'nearest_5', 'nearest_10', 'end_9'], default: 'none' })
  @IsOptional()
  @IsIn(['none', 'nearest_1', 'nearest_5', 'nearest_10', 'end_9'])
  rounding?: string;
  @ApiPropertyOptional({ default: true }) @IsOptional() @IsBoolean() cap_at_mrp?: boolean;
  @ApiPropertyOptional({ enum: ['all', 'company', 'brand', 'category', 'group', 'item'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'company', 'brand', 'category', 'group', 'item'])
  applies_to_type?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Company / brand / category / group / item id' }) @IsOptional() @IsUUID() applies_to_id?: string;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() @Min(0) priority?: number;
}

export class UpdatePurchaseFormulaDto extends PartialType(CreatePurchaseFormulaDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

export class PreviewFormulaDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ example: '72.50' }) @IsNumberString() purchase_rate!: string;
  @ApiPropertyOptional({ example: '68.86', description: 'Defaults to the purchase rate' }) @IsOptional() @IsNumberString() landed_cost?: string;
  @ApiPropertyOptional({ example: '100' }) @IsOptional() @IsNumberString() mrp?: string;
}
