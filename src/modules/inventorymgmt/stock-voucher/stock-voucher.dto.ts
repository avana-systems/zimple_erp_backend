import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export const STOCK_VOUCHER_TYPES = ['consumption', 'wastage', 'theft', 'material_issue', 'material_receipt'] as const;
export type StockVoucherType = (typeof STOCK_VOUCHER_TYPES)[number];

export class StockVoucherLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Lot; issues default to earliest expiry / oldest first' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiProperty({ example: '3' }) @IsNumberString() item_qty!: string;
  @ApiPropertyOptional({ example: '40.00', description: 'Material receipt into a new lot: unit cost' }) @IsOptional() @IsNumberString() item_pur_rate?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumberString() item_mrp?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumberString() item_sale_rate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) batch_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) expiry_date?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) remarks?: string;
}

/** Consumption / wastage / theft-shortage / material issue / material receipt voucher (SRD 5.25-5.28). */
export class CreateStockVoucherDto {
  @ApiProperty({ enum: STOCK_VOUCHER_TYPES }) @IsIn(STOCK_VOUCHER_TYPES) voucher_type!: StockVoucherType;
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) voucher_date?: string;
  @ApiPropertyOptional({ example: 'Kitchen', description: 'Department / person issued to or received from' }) @IsOptional() @IsString() @MaxLength(120) issued_to?: string;
  @ApiPropertyOptional({ example: 'Monthly cleaning supplies' }) @IsOptional() @IsString() @MaxLength(500) reason?: string;
  @ApiPropertyOptional({ default: true, description: 'Post immediately' }) @IsOptional() @IsBoolean() post?: boolean;

  @ApiProperty({ type: [StockVoucherLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => StockVoucherLineDto)
  lines!: StockVoucherLineDto[];
}

export class StockVoucherQueryDto {
  @ApiPropertyOptional({ enum: STOCK_VOUCHER_TYPES }) @IsOptional() @IsIn(STOCK_VOUCHER_TYPES) voucher_type?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ enum: ['draft', 'posted', 'cancelled'] }) @IsOptional() @IsIn(['draft', 'posted', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;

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
