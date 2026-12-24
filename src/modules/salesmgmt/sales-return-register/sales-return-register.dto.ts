import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';

/**
 * cash · original_mop · bank (UPI / bank transfer) · credit_note (future use) · khata (adjust in the customer's ledger:
 * other open bills, oldest first; anything left stays as a credit note) · none.
 */
export const REFUND_METHODS = ['cash', 'original_mop', 'credit_note', 'bank', 'khata', 'none'] as const;

export class SalesReturnLineDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Bill line being returned (copies item, lot, rate, discount and GST)' })
  @IsOptional()
  @IsUUID()
  sales_register_details_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Without a bill line' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Lot the goods go back into (required without a bill line)' })
  @IsOptional()
  @IsUUID()
  item_child_barcode_id?: string;

  @ApiProperty({ example: '1' })
  @IsNumberString()
  item_qty!: string;

  @ApiPropertyOptional({ example: '95.00', description: 'Without a bill line; defaults to the lot sale rate' })
  @IsOptional()
  @IsNumberString()
  item_sale_rate?: string;

  @ApiPropertyOptional({ description: "false = damaged: held in quarantine. Defaults to the return reason's setting" })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;

  @ApiPropertyOptional({ example: 'Seal broken' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  return_reason?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serial_numbers?: string[];
}

/** Sales return at the POS (SRD 3.04). */
export class CreateSalesReturnDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Original bill' })
  @IsOptional()
  @IsUUID()
  sales_register_id?: string;

  @ApiProperty({ format: 'uuid', description: 'Return reason (sales_return_type)' })
  @IsUUID()
  sales_return_type_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Defaults to the bill customer' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ example: '2026-12-03' })
  @IsOptional()
  @IsDateString({ strict: true })
  business_date?: string;

  @ApiProperty({ type: [SalesReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SalesReturnLineDto)
  lines!: SalesReturnLineDto[];

  @ApiProperty({ enum: REFUND_METHODS, description: 'How the money goes back (SRD: Refund Method)' })
  @IsIn(REFUND_METHODS)
  refund_method!: (typeof REFUND_METHODS)[number];

  @ApiPropertyOptional({ example: 90, description: 'Credit note validity for credit_note / khata refunds; defaults to the sales setting' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3650)
  credit_note_validity_days?: number;

  @ApiPropertyOptional({ format: 'uuid', description: 'Payment mode for bank / UPI refunds' })
  @IsOptional()
  @IsUUID()
  mode_of_payment_id?: string;

  @ApiPropertyOptional({ description: 'UTR / transaction or transporter reference' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  reference_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comments?: string;
}

export class SalesReturnQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() customer_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() sales_register_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() cashier_shift_id?: string;
  @ApiPropertyOptional({ enum: REFUND_METHODS }) @IsOptional() @IsIn(REFUND_METHODS) refund_method?: string;
  @ApiPropertyOptional({ enum: ['posted', 'cancelled'] }) @IsOptional() @IsIn(['posted', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;
  @ApiPropertyOptional({ description: 'Return / credit note no, bill no, customer name, phone or GSTIN' }) @IsOptional() @IsString() @MaxLength(60) search?: string;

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

/** "Fetch Invoice": by bill number (as printed) or id. */
export class ReturnInvoiceLookupQueryDto {
  @ApiPropertyOptional({ example: 'BL/24-25/INV-1042' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  bill_num?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_register_id?: string;
}

/** "Return Details" header of a new return. */
export class ReturnContextQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @IsDateString({ strict: true })
  business_date?: string;
}
