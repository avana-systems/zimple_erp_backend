import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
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
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SalesLineDto } from '../sales-document/sales-document.dto';

/** "Advance Recd": money taken against the order (not credit / credit note / loyalty points). */
export class SalesOrderAdvanceDto {
  @ApiProperty({ format: 'uuid', description: 'Cash, UPI, card or bank payment mode' })
  @IsUUID()
  mode_of_payment_id!: string;

  @ApiProperty({ example: '15000.00' })
  @IsNumberString()
  amount!: string;

  @ApiPropertyOptional({ example: 'UPI-REF-8812' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  reference_no?: string;

  @ApiPropertyOptional({ format: 'uuid', description: "Till taking the money; required when sales settings require an open shift" })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comments?: string;
}

/** Create or replace a sales order (SRD 3.09-3.10); saved as draft ("Hold Order", reserves stock for a few days) unless post: true ("Confirm Sales Order"). */
export class SaveSalesOrderRegisterDto {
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
  order_date?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Promised delivery date; reservations lapse at the end of this day' })
  @IsOptional()
  @IsDateString({ strict: true })
  expected_delivery_date?: string;

  @ApiPropertyOptional({ example: 'MM-PO-7741', description: "CUSTOMER PO REF: the buyer's purchase order number" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  customer_po_ref?: string;

  @ApiPropertyOptional({ example: '2026-12-02' })
  @IsOptional()
  @IsDateString({ strict: true })
  customer_po_date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Import Quotation: posted quotation this order is made from (create only); lines may carry its source_line_id' })
  @IsOptional()
  @IsUUID()
  source_quotation_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_charges?: string;

  @ApiPropertyOptional({ example: '3210.00', description: 'Order Discount (spread over the lines before GST)' })
  @IsOptional()
  @IsNumberString()
  other_discounts?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comments?: string;

  @ApiPropertyOptional({ default: false, description: 'Confirm (F8): post; stock is reserved either way, a confirmed reservation runs to the delivery date' })
  @IsOptional()
  @IsBoolean()
  post?: boolean;

  @ApiPropertyOptional({ type: SalesOrderAdvanceDto, description: 'Advance received with this save (recorded once per call)' })
  @IsOptional()
  @ValidateNested()
  @Type(() => SalesOrderAdvanceDto)
  advance?: SalesOrderAdvanceDto;

  @ApiProperty({ type: [SalesLineDto], description: 'Lines without item_sale_rate are priced from the item tiers for their quantity' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SalesLineDto)
  lines!: SalesLineDto[];
}

/** Order Summary preview; order_id = the draft being edited (its own reservations and advances count). */
export class PreviewSalesOrderRegisterDto extends SaveSalesOrderRegisterDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  order_id?: string;
}

export class ConvertSalesOrderRegisterDto {
  @ApiProperty({ enum: ['sales_proforma', 'sales_delivery_challan'] })
  @IsIn(['sales_proforma', 'sales_delivery_challan'])
  to!: 'sales_quotation' | 'sales_order' | 'sales_proforma' | 'sales_delivery_challan';
}

export class SalesOrderContextQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-24' })
  @IsOptional()
  @IsDateString({ strict: true })
  order_date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Selected customer: adds the credit panel (limit, outstanding, open orders, available)' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Till taking advances: adds its open shift' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;
}

/** "Fast Pick / Popular Items": most-ordered items at the location, by item category tab. */
export class PopularItemsQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Category tab ("Groceries"); omitted = All Items' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;

  @ApiPropertyOptional({ default: 90, description: 'Look-back window for popularity (days)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(7)
  @Max(365)
  days?: number;

  @ApiPropertyOptional({ default: 24 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SalesOrderAvailabilityQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ description: 'Comma-separated item ids (up to 200)', example: 'uuid1,uuid2' })
  @Transform(({ value }) => (Array.isArray(value) ? value : String(value ?? '').split(',')).map((v: string) => v.trim()).filter(Boolean))
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  item_ids!: string[];

  @ApiPropertyOptional({ format: 'uuid', description: "Order being edited: its own reservations count as available to it" })
  @IsOptional()
  @IsUUID()
  exclude_order_id?: string;
}

export class ImportQuotationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ description: 'Quotation number, customer name or reference' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}

/** Pays back the whole unadjusted balance of one advance receipt, in the mode it was received. */
export class RefundSalesOrderAdvanceDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Till paying it out; required when sales settings require an open shift' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;

  @ApiProperty({ example: 'Order cancelled by customer' })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}

// ---------------------------------------------------------------- Sales Order Register & Fulfillment Tracker

/** Fulfilment status of a sales order in the register ("Pending", "Invoiced", …). */
export const ORDER_LIFECYCLE = ['held', 'pending', 'partially_dispatched', 'dispatched', 'partially_invoiced', 'invoiced', 'cancelled'] as const;
export type OrderLifecycle = (typeof ORDER_LIFECYCLE)[number];
/**
 * "All Fulfillment" filter: a lifecycle status, or open (confirmed, not fully invoiced), pending_dispatch (confirmed,
 * nothing out yet), overdue / due_today (open, by expected delivery). Older clients: draft = held, posted = any confirmed.
 */
export const ORDER_STATUS_FILTERS = [...ORDER_LIFECYCLE, 'open', 'pending_dispatch', 'overdue', 'due_today', 'draft', 'posted'] as const;
/** Today / This Week (Monday–Sunday) / This Month, in IST; overrides from / to. */
export const ORDER_PERIODS = ['today', 'this_week', 'this_month'] as const;

/** Filters shared by the register list, summary tiles, Excel export and register print. */
export class OrderRegisterFilterDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ enum: ORDER_PERIODS, description: 'Today / This Week / This Month (IST); overrides from / to' })
  @IsOptional()
  @IsIn(ORDER_PERIODS)
  period?: (typeof ORDER_PERIODS)[number];

  @ApiPropertyOptional({ example: '2025-03-01', description: 'Order date from' })
  @IsOptional()
  @IsDateString({ strict: true })
  from?: string;

  @ApiPropertyOptional({ example: '2025-03-31' })
  @IsOptional()
  @IsDateString({ strict: true })
  to?: string;

  @ApiPropertyOptional({ description: 'SO no, customer name / phone, customer PO ref or GSTIN' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;
}

export class OrderRegisterQueryDto extends OrderRegisterFilterDto {
  @ApiPropertyOptional({ enum: ORDER_STATUS_FILTERS, description: 'All Fulfillment = omit' })
  @IsOptional()
  @IsIn(ORDER_STATUS_FILTERS)
  status?: (typeof ORDER_STATUS_FILTERS)[number];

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
