import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { SalesLineDto } from '../sales-document/sales-document.dto';

/** Create or replace a quotation (SRD 3.07-3.08); saved as draft unless post: true. */
export class SaveSalesQuotationRegisterDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ example: 'Walk-in enquiry' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customer_name?: string;

  @ApiPropertyOptional({ example: '2026-12-03', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  quotation_date?: string;

  @ApiPropertyOptional({ example: 'ENQ-2025-884', description: 'REFERENCE / ENQUIRY: customer enquiry or RFQ number' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  reference_no?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Quote valid until; defaults to the quotation date + sales setting quotation_validity_days (14)' })
  @IsOptional()
  @IsDateString({ strict: true })
  valid_until?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_charges?: string;

  @ApiPropertyOptional({ example: '214.12', description: 'Additional discount: spread over the lines before GST (as on the bill); above max_bill_discount_pct needs salesmgmt.discount.override' })
  @IsOptional()
  @IsNumberString()
  other_discounts?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comments?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post?: boolean;

  @ApiProperty({ type: [SalesLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SalesLineDto)
  lines!: SalesLineDto[];
}

export class ConvertSalesQuotationRegisterDto {
  @ApiProperty({ enum: ['sales_order', 'sales_proforma'] })
  @IsIn(['sales_order', 'sales_proforma'])
  to!: 'sales_quotation' | 'sales_order' | 'sales_proforma' | 'sales_delivery_challan';
}

/** Status shown on the Quotation Register (derived from status, conversion and validity). */
export const QUOTATION_LIFECYCLE = ['draft', 'open', 'expiring_soon', 'expired', 'converted', 'renewed', 'cancelled'] as const;
export type QuotationLifecycle = (typeof QUOTATION_LIFECYCLE)[number];

/** Filters shared by the register list, summary tiles, Excel export and register print. */
export class QuotationRegisterFilterDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'All Salespersons = omit' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ example: '2025-03-01', description: 'Quotation date from (Today / This Week / This Month are computed by the client)' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2025-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'Quotation no, customer name, GSTIN or phone' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiPropertyOptional({ default: 7, description: 'An open quote expiring within this many days counts as "Expiring Soon"' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  expiring_within_days: number = 7;
}

export class QuotationRegisterQueryDto extends QuotationRegisterFilterDto {
  @ApiPropertyOptional({ enum: QUOTATION_LIFECYCLE, description: 'All Status = omit; converted = to order, proforma or invoice' })
  @IsOptional()
  @IsIn(QUOTATION_LIFECYCLE)
  status?: QuotationLifecycle;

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

/** "Renew Quote": a fresh draft (or posted) quotation with the same customer and lines; the old one is marked renewed. */
export class RenewSalesQuotationRegisterDto {
  @ApiPropertyOptional({ example: '2026-12-24', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  quotation_date?: string;

  @ApiPropertyOptional({ example: '2027-01-07', description: 'Defaults to the new date plus the original quote validity' })
  @IsOptional()
  @IsDateString({ strict: true })
  valid_until?: string;

  @ApiPropertyOptional({ default: false, description: 'true = re-price lines at current sale rates instead of the quoted rates' })
  @IsOptional()
  @IsBoolean()
  reprice?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post?: boolean;
}

/** Header of a new quotation: next number, default validity and terms. */
export class QuotationContextQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-24', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  quotation_date?: string;
}

/** "Send WhatsApp": defaults to the customer's WhatsApp number, then their phone. */
export class SendSalesQuotationWhatsAppDto {
  @ApiPropertyOptional({ example: '+91 98112 45890' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  to?: string;
}
