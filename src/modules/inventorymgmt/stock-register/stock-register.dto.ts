import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

const bool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

class PageQuery {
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
  @Max(500)
  pageSize: number = 50;
}

export class StockOnHandQueryDto extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ description: 'Item name, product code or child barcode' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ default: true, description: 'Hide lots with zero quantity' })
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  in_stock_only: boolean = true;

  @ApiPropertyOptional({ description: 'Lots expiring on or before this date' })
  @IsOptional()
  @IsDateString({ strict: true })
  expiring_before?: string;
}

export class StockItemSummaryQueryDto extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class StockLedgerQueryDto extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_child_barcode_id?: string;

  @ApiPropertyOptional({ enum: ['opening_stock', 'stock_manipulation', 'physical_stock_taking', 'purchase_challan', 'purchase_invoice', 'purchase_return'] })
  @IsOptional()
  @IsIn(['opening_stock', 'stock_manipulation', 'physical_stock_taking', 'purchase_challan', 'purchase_invoice', 'purchase_return'])
  source_doc_type?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  source_doc_id?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;
}

export class ItemLotQueryDto extends PageQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;
}

export class StockValuationQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Omit for all locations' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ example: '2027-03-31', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  as_of?: string;

  @ApiPropertyOptional({ enum: ['lot', 'weighted_average', 'fifo'], default: 'lot' })
  @IsOptional()
  @IsIn(['lot', 'weighted_average', 'fifo'])
  method?: 'lot' | 'weighted_average' | 'fifo';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;
}

export class ConsignmentQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;
}
