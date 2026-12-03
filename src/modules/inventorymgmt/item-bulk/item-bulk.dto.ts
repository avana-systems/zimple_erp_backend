import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';

/** One spreadsheet row; masters are given by name and resolved (or created) by the import. */
export class BulkItemRowDto {
  @ApiProperty({ example: 'Parle-G 800g' }) @IsString() @IsNotEmpty() @MaxLength(200) item_name!: string;
  @ApiPropertyOptional({ example: 'NOS', description: 'Unit name or GST UQC (default NOS)' }) @IsOptional() @IsString() @MaxLength(40) unit?: string;
  @ApiPropertyOptional({ example: 'FG', description: 'Item type symbol or name (default first stock-tracked type)' }) @IsOptional() @IsString() @MaxLength(40) item_type?: string;
  @ApiProperty({ example: '5', description: 'GST rate %' }) @IsNumberString() gst_rate!: string;
  @ApiPropertyOptional({ example: 'Biscuits' }) @IsOptional() @IsString() @MaxLength(80) category?: string;
  @ApiPropertyOptional({ example: 'Glucose' }) @IsOptional() @IsString() @MaxLength(80) group?: string;
  @ApiPropertyOptional({ example: 'Parle' }) @IsOptional() @IsString() @MaxLength(80) brand?: string;
  @ApiPropertyOptional({ example: '19053100' }) @IsOptional() @IsString() @MaxLength(8) hsn?: string;
  @ApiPropertyOptional({ example: '8901719110016' }) @IsOptional() @IsString() @MaxLength(64) barcode?: string;
  @ApiPropertyOptional({ example: 'PG-800' }) @IsOptional() @IsString() @MaxLength(40) product_code?: string;
  @ApiPropertyOptional({ example: '100.00' }) @IsOptional() @IsNumberString() mrp?: string;
  @ApiPropertyOptional({ example: '95.00' }) @IsOptional() @IsNumberString() sale_rate?: string;
}

/** Bulk product import (SRD 5.09). */
export class BulkImportDto {
  @ApiProperty({ type: [BulkItemRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => BulkItemRowDto)
  rows!: BulkItemRowDto[];

  @ApiPropertyOptional({ default: true, description: 'Create categories / groups / brands / HSN codes that do not exist yet' })
  @IsOptional()
  @IsBoolean()
  create_missing_masters?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Validate only; nothing is written' }) @IsOptional() @IsBoolean() dry_run?: boolean;
}

export class BulkEditChangesDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_category_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_group_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_brand_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_tax_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_hsn_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) item_shelf?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
  @ApiPropertyOptional({ example: '5', description: 'Change default sale rate by this % (negative to reduce)' }) @IsOptional() @IsNumberString() sales_rate_change_pct?: string;
  @ApiPropertyOptional({ example: '0', description: 'Change default MRP by this %' }) @IsOptional() @IsNumberString() mrp_change_pct?: string;
}

/** Bulk product edit (SRD 5.10). */
export class BulkEditDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @IsUUID('all', { each: true }) item_master_ids!: string[];
  @ApiProperty({ type: BulkEditChangesDto }) @ValidateNested() @Type(() => BulkEditChangesDto) changes!: BulkEditChangesDto;
}
