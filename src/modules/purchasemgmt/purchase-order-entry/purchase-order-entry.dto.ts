import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsUUID } from 'class-validator';

/** New Purchase Order screen bootstrap for one ordering location. */
export class PurchaseOrderContextQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Ordering / receiving location ("Connaught Place Main Warehouse")' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-24', description: 'PO date: picks the financial year and quarter (today when omitted)' })
  @IsOptional()
  @IsDateString({ strict: true })
  order_date?: string;
}

/** "Load Reorder Items": due reorder suggestions as ready-to-add order lines. */
export class ReorderLinesQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: "Supplier on the order: only items it is the preferred / last supplier of, priced at its last rate" })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;
}
