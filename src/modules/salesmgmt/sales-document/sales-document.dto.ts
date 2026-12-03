import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** A sales line: pick an item (or scan a code); bills draw from lots automatically when no lot is named. */
export class SalesLineDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ example: '200000010001', description: 'Scanned child barcode, manufacturer barcode or product code' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  code?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Lot to sell from; omitted = earliest expiry / oldest lot first' })
  @IsOptional()
  @IsUUID()
  item_child_barcode_id?: string;

  @ApiProperty({ example: '2' })
  @IsNumberString()
  item_qty!: string;

  @ApiPropertyOptional({ example: '95.00', description: "Defaults to the lot's sale rate, then the item's default" })
  @IsOptional()
  @IsNumberString()
  item_sale_rate?: string;

  @ApiPropertyOptional({ example: '5', description: 'Above the configured limit needs salesmgmt.discount.override' })
  @IsOptional()
  @IsNumberString()
  discount_pct?: string;

  @ApiPropertyOptional({ example: '10.00' })
  @IsOptional()
  @IsNumberString()
  discount_amount?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_tax_master_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Serial numbers sold (serial-tracked items)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  serial_numbers?: string[];

  @ApiPropertyOptional({ format: 'uuid', description: 'Line of the source document (order / challan / proforma / quotation)' })
  @IsOptional()
  @IsUUID()
  source_line_id?: string;
}

/** A payment against a bill (split payments = several rows). */
export class SalesPaymentDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mode_of_payment_id!: string;

  @ApiProperty({ example: '500.00' })
  @IsNumberString()
  amount!: string;

  @ApiPropertyOptional({ example: 'UPI-REF-8812' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  reference_no?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Credit note being redeemed (credit_note payment mode)' })
  @IsOptional()
  @IsUUID()
  credit_note_id?: string;
}

export class SalesRegisterQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  cashier_shift_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ enum: ['posted', 'cancelled'] })
  @IsOptional()
  @IsIn(['posted', 'cancelled', 'draft'])
  status?: string;

  @ApiPropertyOptional({ enum: ['paid', 'partial', 'unpaid'] })
  @IsOptional()
  @IsIn(['paid', 'partial', 'unpaid'])
  payment_status?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Document number, customer name or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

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
