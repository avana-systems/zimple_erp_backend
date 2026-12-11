import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

const toBool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

/** Supplier and receiving location give the "last purchase" terms and stock on hand. */
export class PurchaseScanQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier: adds what they last charged for the item' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Receiving location: stock_qty there (all locations when omitted)' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;
}

export class PurchaseItemSearchQueryDto extends PurchaseScanQueryDto {
  @ApiPropertyOptional({ example: 'fortune', description: 'Name, SKU, brand, HSN prefix or exact barcode' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Category chip (primary or secondary category)' })
  @IsOptional()
  @IsUUID()
  item_category_id?: string;

  @ApiPropertyOptional({ default: false, description: "Only items this supplier has billed before (the supplier's catalog)" })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  supplier_items_only?: boolean;

  @ApiPropertyOptional({ default: 25 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class QuickCategoriesQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Supplier: counts and orders by the SKUs they have billed' })
  @IsOptional()
  @IsUUID()
  account_master_id?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  supplier_items_only?: boolean;

  @ApiPropertyOptional({ default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class ImportLinesQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'GRN / challan to bill' })
  @IsOptional()
  @IsUUID()
  purchase_challan_register_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Purchase order to bill (lines not yet billed)' })
  @IsOptional()
  @IsUUID()
  purchase_order_register_id?: string;
}

/** "Batch verified": checks one batch before the line is added to the bill. */
export class BatchCheckQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_master_id!: string;

  @ApiPropertyOptional({ example: 'SN-890' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  batch_no?: string;

  @ApiPropertyOptional({ example: '2025-01-15' })
  @IsOptional()
  @IsDateString({ strict: true })
  mfg_date?: string;

  @ApiPropertyOptional({ example: '2025-11-30' })
  @IsOptional()
  @IsDateString({ strict: true })
  expiry_date?: string;

  @ApiPropertyOptional({ example: '145.00', description: 'MRP being entered: flags a batch already on file at another MRP' })
  @IsOptional()
  @IsNumberString()
  item_child_mrp?: string;

  @ApiPropertyOptional({ example: '2026-12-11', description: 'Bill date the dates are checked against (today when omitted)' })
  @IsOptional()
  @IsDateString({ strict: true })
  bill_date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Receiving location: stock of existing lots there (all locations when omitted)' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;
}

/** Screen bootstrap: header, bill number, counter and badges for one receiving location. */
export class PurchaseEntryContextQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Receiving location ("Connaught Place Main Warehouse")' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ example: '2026-12-11', description: 'Bill date: picks the financial year and period (today when omitted)' })
  @IsOptional()
  @IsDateString({ strict: true })
  bill_date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Purchase counter to show; the first active counter of the location when omitted' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;
}

/** "Search a vendor or pick from frequent catalog": suppliers billed most often recently. */
export class FrequentSuppliersQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only bills received at this location' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ default: 90, description: 'Look-back window in days' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(730)
  days?: number;

  @ApiPropertyOptional({ default: 8 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
