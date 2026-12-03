import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

/** Seller side: share a posted sales bill. */
export class ShareBillDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() sales_register_id!: string;
  @ApiPropertyOptional({ example: '29AAPFU0939F1ZR', description: 'Only this buyer GSTIN may import' }) @IsOptional() @Matches(/^[0-9A-Z]{15}$/) buyer_gstin?: string;
  @ApiPropertyOptional({ example: 30, default: 30 }) @IsOptional() @IsInt() @Min(1) @Max(365) valid_days?: number;
}

export class ItemMappingDto {
  @ApiProperty({ example: 1, description: 'Line number in the shared bill' }) @IsInt() @Min(1) line_no!: number;
  @ApiProperty({ format: 'uuid', description: 'Our item for that line' }) @IsUUID() item_master_id!: string;
}

/** Buyer side: import the shared bill as a purchase invoice. */
export class ImportCommunityBillDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-05', description: "Defaults to the seller's bill date" }) @IsOptional() @IsDateString({ strict: true }) purchase_invoice_date?: string;
  @ApiPropertyOptional({ default: false, description: 'Create the supplier from the seller details when not found' }) @IsOptional() @IsBoolean() create_supplier?: boolean;
  @ApiPropertyOptional({ type: [ItemMappingDto], description: 'Overrides / fills product matches; remembered for next time' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ItemMappingDto)
  mappings?: ItemMappingDto[];
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() post?: boolean;
}

export class ShareCodeParamDto {
  @ApiProperty({ example: 'K7Q2M9XW4P' }) @IsString() @MaxLength(16) code!: string;
}
