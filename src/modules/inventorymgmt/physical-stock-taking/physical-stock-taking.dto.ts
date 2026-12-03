import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class CreatePhysicalStockTakingDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-03', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  count_date?: string;

  @ApiPropertyOptional({ example: 'Quarterly count, aisle 1-4' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class StockCountLineDto {
  @ApiProperty({ format: 'uuid', description: 'Counted lot' })
  @IsUUID()
  item_child_barcode_id!: string;

  @ApiProperty({ example: '23', description: 'Counted quantity (0 allowed)' })
  @IsNumberString()
  item_child_qty!: string;
}

/** Adds or overwrites counted lines (matched by lot). */
export class UpsertStockCountLinesDto {
  @ApiProperty({ type: [StockCountLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => StockCountLineDto)
  lines!: StockCountLineDto[];
}

export class PhysicalStockTakingQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ enum: ['draft', 'posted', 'cancelled'] })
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
