import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/**
 * Stock adjustment of one lot. Issues ('-' types) need item_child_barcode_id; receipts ('+' types) take
 * an existing lot or rates for a new one (item_pur_rate, optional MRP / sale rate / batch / expiry).
 */
export class CreateStockManipulationDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ format: 'uuid', description: 'Damage, Expiry, Excess Found, …' })
  @IsUUID()
  stock_manipulation_type_id!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Lot to adjust; required for issue types' })
  @IsOptional()
  @IsUUID()
  item_child_barcode_id?: string;

  @ApiProperty({ example: '2', description: 'Positive; the type decides in or out' })
  @IsNumberString()
  item_qty!: string;

  @ApiPropertyOptional({ example: '72.50', description: 'New lot only' })
  @IsOptional()
  @IsNumberString()
  item_pur_rate?: string;

  @ApiPropertyOptional({ example: '100.00', description: 'New lot only' })
  @IsOptional()
  @IsNumberString()
  item_mrp?: string;

  @ApiPropertyOptional({ example: '95.00', description: 'New lot only' })
  @IsOptional()
  @IsNumberString()
  item_sale_rate?: string;

  @ApiPropertyOptional({ description: 'New lot only' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  batch_no?: string;

  @ApiPropertyOptional({ description: 'New lot only' })
  @IsOptional()
  @IsDateString({ strict: true })
  expiry_date?: string;

  @ApiPropertyOptional({ example: '2026-12-03', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  stock_manipulation_date?: string;

  @ApiPropertyOptional({ example: 'Packets torn in transit' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  stock_manipulation_comments?: string;
}

export class StockManipulationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  stock_manipulation_type_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ enum: ['posted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'posted', 'cancelled'])
  status?: string;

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
