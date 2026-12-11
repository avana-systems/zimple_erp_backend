import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class HeldLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) item_barcode?: string;
  @ApiProperty({ example: '2' }) @IsNumberString() item_qty!: string;
  @ApiPropertyOptional({ example: '95.00' }) @IsOptional() @IsNumberString() item_sale_rate?: string;
  @ApiPropertyOptional({ example: '0' }) @IsOptional() @IsNumberString() item_discount_pct?: string;
  @ApiPropertyOptional({ example: '10.00', description: 'Line discount typed as an amount' }) @IsOptional() @IsNumberString() item_discount_amount?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'GST override on the line' }) @IsOptional() @IsUUID() item_tax_master_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'Serials picked (serial-tracked items)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  serial_numbers?: string[];
}

/** Park the current POS cart (SRD: Held Bills / Pending Bills). Header fields use the POS bill names, so a recall can be billed as is. */
export class HoldBillDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() counter_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() customer_master_id?: string;
  @ApiPropertyOptional({ example: 'Table 4 / Mr. Rao' }) @IsOptional() @IsString() @MaxLength(80) pending_bill_name?: string;

  @ApiPropertyOptional({ example: 'DIWALI100' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z0-9_-]{3,30}$/)
  coupon_code?: string;

  @ApiPropertyOptional({ example: '0.00', description: 'Bill-level discount amount' }) @IsOptional() @IsNumberString() other_discounts?: string;
  @ApiPropertyOptional({ example: '0.00' }) @IsOptional() @IsNumberString() other_charges?: string;
  @ApiPropertyOptional({ example: 'Walk-in' }) @IsOptional() @IsString() @MaxLength(120) customer_name?: string;
  @ApiPropertyOptional({ example: '9845012345' }) @IsOptional() @IsString() @MaxLength(16) customer_phone?: string;

  @ApiPropertyOptional({ example: '07AAACB2143D1ZT' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @MaxLength(15)
  customer_gstin?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) billing_address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) shipping_address?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() sales_type_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() sales_agent_master_id?: string;
  @ApiPropertyOptional({ description: 'false = cart was billed without automatic schemes' }) @IsOptional() @IsBoolean() apply_schemes?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) comments?: string;

  @ApiProperty({ type: [HeldLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => HeldLineDto)
  lines!: HeldLineDto[];
}

export class HeldBillQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() counter_master_id?: string;
}
