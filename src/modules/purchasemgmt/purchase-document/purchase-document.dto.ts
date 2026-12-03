import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Fields every purchase line accepts. Registers add their own link to the source line. */
export class PurchaseLineBaseDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_master_id!: string;

  @ApiPropertyOptional({ example: '8901719110016', description: 'Barcode scanned for the line' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  item_barcode?: string;

  @ApiProperty({ example: '24', description: 'Billed quantity (> 0)' })
  @IsNumberString()
  item_child_qty!: string;

  @ApiPropertyOptional({ example: '2', description: 'Free quantity (scheme), not charged' })
  @IsOptional()
  @IsNumberString()
  item_child_free_qty?: string;

  @ApiPropertyOptional({ example: '72.50', description: 'Purchase rate before tax; taken from the source line when linked' })
  @IsOptional()
  @IsNumberString()
  item_child_purchase_rate?: string;

  @ApiPropertyOptional({ example: '100.00' })
  @IsOptional()
  @IsNumberString()
  item_child_mrp?: string;

  @ApiPropertyOptional({ example: '95.00' })
  @IsOptional()
  @IsNumberString()
  item_child_sales_rate?: string;

  @ApiPropertyOptional({ example: '5', description: 'Line discount %; wins over discount_amount' })
  @IsOptional()
  @IsNumberString()
  discount_pct?: string;

  @ApiPropertyOptional({ example: '10.00' })
  @IsOptional()
  @IsNumberString()
  discount_amount?: string;

  @ApiPropertyOptional({ format: 'uuid', description: "GST slab; defaults to the item's" })
  @IsOptional()
  @IsUUID()
  item_tax_master_id?: string;

  @ApiPropertyOptional({ example: 'B2611' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  batch_no?: string;

  @ApiPropertyOptional({ example: '2026-11-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  mfg_date?: string;

  @ApiPropertyOptional({ example: '2027-10-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  expiry_date?: string;
}

/** Lines that can name a lot: receive into an existing lot, or return out of one. */
export class PurchaseLotLineBaseDto extends PurchaseLineBaseDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Existing lot (child barcode)' })
  @IsOptional()
  @IsUUID()
  item_child_barcode_id?: string;

  @ApiPropertyOptional({ default: false, description: "Received on consignment: stays the supplier's until sold (GRN / invoice)" })
  @IsOptional()
  @IsBoolean()
  is_consignment?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Serial numbers received / returned (serial-tracked items; used when posting in the same request)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serial_numbers?: string[];
}

/** Header fields every purchase register accepts. */
export class PurchaseDocumentBaseDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ format: 'uuid', description: 'Supplier (accounts_master under Sundry Creditors)' })
  @IsUUID()
  account_master_id!: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_charges?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_discounts?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  freight?: string;

  @ApiPropertyOptional({ example: '-0.40', description: 'Omit to round the net to the nearest rupee' })
  @IsOptional()
  @Matches(/^-?\d+(\.\d{1,2})?$/)
  round_off?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;

  @ApiPropertyOptional({ default: false, description: 'Post right after saving' })
  @IsOptional()
  @IsBoolean()
  post?: boolean;
}

export class PurchaseDocumentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  financial_year_id?: string;

  @ApiPropertyOptional({ enum: ['draft', 'posted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'posted', 'cancelled'])
  status?: string;

  @ApiPropertyOptional({ example: '2026-04-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2027-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Document number contains' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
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
