import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { PriceTierDto } from '../../inventorymgmt/item-price-tier/item-price-tier.dto';
import { PurchaseDocumentBaseDto, PurchaseLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseOrderRegisterLineDto extends PurchaseLineBaseDto {
  @ApiPropertyOptional({
    type: [PriceTierDto],
    description:
      'Line "Tier Pricing" (T1 Qty≥1 ₹138 · T2 Qty≥10 9% MD …), priced against the line MRP (else the item MRP). ' +
      'Applied to the item\'s tiers when a GRN / bill against this order is posted. Omit to leave the item tiers alone; [] clears them on receipt.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PriceTierDto)
  sale_price_tiers?: PriceTierDto[];
}

/** Create or replace a purchase order (saved as draft unless post: true). */
export class SavePurchaseOrderRegisterDto extends PurchaseDocumentBaseDto {
  @ApiPropertyOptional({ description: 'Leave empty to auto-number (PO/<FY>/00001)' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_order_no?: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_order_date!: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Expected delivery date' })
  @IsOptional()
  @IsDateString({ strict: true })
  expected_date?: string;

  @ApiPropertyOptional({ example: 30, description: "Credit days (Net N Days); defaults to the supplier's credit period" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  payment_terms_days?: number;

  @ApiPropertyOptional({ example: 'Net 30 Days', description: 'Printed terms; defaults to "Net <days> Days" / "Immediate"' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  payment_terms?: string;

  @ApiProperty({ type: [PurchaseOrderRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderRegisterLineDto)
  lines!: PurchaseOrderRegisterLineDto[];
}

/** Body of POST /purchase-orders/preview: the order as it stands on screen. */
export class PreviewPurchaseOrderRegisterDto extends OmitType(SavePurchaseOrderRegisterDto, ['post'] as const) {}

export class PreviewPurchaseOrderQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Draft being edited' })
  @IsOptional()
  @IsUUID()
  purchase_order_register_id?: string;
}

export const PO_PERIODS = ['today', 'this_week', 'this_month'] as const;
export const PO_STATUS_FILTERS = [
  'draft',
  'pending_approval',
  'open',
  'partially_received',
  'received',
  'closed',
  'cancelled',
  'pending_delivery',
  'overdue',
  'active',
] as const;

/** Purchase Order Register filters (tiles use them too, without status). */
export class PurchaseOrderRegisterFilterDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'All Suppliers = omit' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ enum: PO_PERIODS, description: 'Today / This Week / This Month (IST); overrides from / to' })
  @IsOptional()
  @IsIn(PO_PERIODS)
  period?: (typeof PO_PERIODS)[number];

  @ApiPropertyOptional({ example: '2025-03-01', description: 'PO date from' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2025-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: '"Search PO Number, Supplier, GSTIN…"' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}

export class PurchaseOrderRegisterQueryDto extends PurchaseOrderRegisterFilterDto {
  @ApiPropertyOptional({
    enum: PO_STATUS_FILTERS,
    description:
      'All Status = omit. open = issued, nothing received; partially_received = Partial GRN; received = fully received, not fully billed; closed = Billed & Closed; ' +
      'pending_delivery = open + partially received, not overdue; overdue = past expected delivery with quantity to receive; active = issued and not closed',
  })
  @IsOptional()
  @IsIn(PO_STATUS_FILTERS)
  status?: (typeof PO_STATUS_FILTERS)[number];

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
