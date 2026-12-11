import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/**
 * Hold the purchase entry as typed. Only the location is required: the supplier, the supplier's bill number
 * and incomplete lines are kept as they are and validated when the bill is saved.
 */
export class HoldPurchaseBillDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier, when chosen' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ example: 'HCC truck – waiting for bill copy' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  pending_bill_name?: string;

  @ApiPropertyOptional({ example: 'INV/4471' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_invoice_no?: string;

  @ApiPropertyOptional({ description: 'Other header fields as typed (dates, links, charges, payment terms, …)' })
  @IsOptional()
  @IsObject()
  header?: Record<string, unknown>;

  @ApiProperty({ type: 'array', items: { type: 'object' }, description: 'Lines as typed (same fields as purchase invoice lines; may be incomplete)' })
  @IsArray()
  @ArrayMaxSize(500)
  @IsObject({ each: true })
  @Type(() => Object)
  lines!: Record<string, unknown>[];
}

export class HeldPurchaseBillQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;
}
