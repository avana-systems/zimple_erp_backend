import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { SalesLineDto } from '../sales-document/sales-document.dto';

/** Create or replace a proforma invoice (SRD 3.11-3.12); saved as draft unless post: true. */
export class SaveSalesProformaRegisterDto {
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
  proforma_date?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'DUE DATE: advance / payment due by; defaults to the proforma date + 7 days' })
  @IsOptional()
  @IsDateString({ strict: true })
  valid_until?: string;

  @ApiPropertyOptional({ example: '50', description: '"Advance 50%": share of the PI total asked as advance (0 < pct ≤ 100); omit for the full total' })
  @IsOptional()
  @Matches(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/, { message: 'advance_request_pct must be from 0.01 to 100' })
  advance_request_pct?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_charges?: string;

  @ApiPropertyOptional({ example: '0.00' })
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

export class ConvertSalesProformaRegisterDto {
  @ApiProperty({ enum: ['sales_delivery_challan'] })
  @IsIn(['sales_delivery_challan'])
  to!: 'sales_quotation' | 'sales_order' | 'sales_proforma' | 'sales_delivery_challan';
}

/** Register status of a proforma ("Awaiting Advance", "Converted to Invoice", …). */
export const PROFORMA_LIFECYCLE = [
  'draft',
  'awaiting_advance',
  'partially_paid',
  'advance_paid',
  'converted_to_challan',
  'converted_to_invoice',
  'cancelled',
] as const;
export type ProformaLifecycle = (typeof PROFORMA_LIFECYCLE)[number];
/** Filter values: a lifecycle status, or converted (challan or invoice), pending (posted, not invoiced) or overdue. */
export const PROFORMA_STATUS_FILTERS = [...PROFORMA_LIFECYCLE, 'converted', 'pending_conversion', 'overdue'] as const;

/** Filters shared by the register list, summary tiles, Excel export and register print. */
export class ProformaRegisterFilterDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ example: '2025-03-01', description: 'Proforma date from ("This Month" is computed by the client)' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2025-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'PI no, customer name / phone, linked SO no or GSTIN' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}

export class ProformaRegisterQueryDto extends ProformaRegisterFilterDto {
  @ApiPropertyOptional({ enum: PROFORMA_STATUS_FILTERS, description: 'All Status = omit' })
  @IsOptional()
  @IsIn(PROFORMA_STATUS_FILTERS)
  status?: (typeof PROFORMA_STATUS_FILTERS)[number];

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

/** "New Proforma Invoice (F2)" header. */
export class ProformaContextQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @IsDateString({ strict: true })
  proforma_date?: string;
}

/** "LINKED SO REF" picker: sales orders a proforma can be raised from. */
export class ImportableOrdersQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ description: 'SO no, customer name, customer PO ref or GSTIN' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}

/** New PI from a sales order. */
export class CreateProformaFromOrderDto {
  @ApiPropertyOptional({ example: '50', description: '"Advance 50%": share of the total asked as advance; omit for the full total' })
  @IsOptional()
  @Matches(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/, { message: 'advance_request_pct must be from 0.01 to 100' })
  advance_request_pct?: string;
}

/** "Save & Send PI" on WhatsApp. */
export class SendSalesProformaWhatsAppDto {
  @ApiPropertyOptional({ example: '+91 98201 55410', description: "Defaults to the customer's WhatsApp number, then phone" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  to?: string;
}
