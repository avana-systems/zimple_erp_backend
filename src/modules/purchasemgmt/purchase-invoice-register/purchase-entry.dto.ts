import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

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
