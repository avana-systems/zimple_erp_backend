import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export const SEARCH_GROUPS = [
  'sales_bills',
  'sales_orders',
  'sales_quotations',
  'sales_returns',
  'purchase_invoices',
  'purchase_orders',
  'customers',
  'accounts',
  'items',
  'hsn',
] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

/** ⌘K "Search transactions, accounts, HSN…". */
export class GlobalSearchQueryDto {
  @ApiProperty({ example: 'SO/26-27', description: 'At least 2 characters: a document number, party name, mobile, GSTIN, item, barcode or HSN' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  q!: string;

  @ApiPropertyOptional({ description: `Comma-separated groups to search (default: all the caller may view): ${SEARCH_GROUPS.join(', ')}` })
  @IsOptional()
  @Transform(({ value }) => (Array.isArray(value) ? value : String(value ?? '').split(',')).map((v: string) => v.trim()).filter(Boolean))
  @IsArray()
  @ArrayMaxSize(SEARCH_GROUPS.length)
  @IsIn(SEARCH_GROUPS, { each: true })
  types?: SearchGroup[];

  @ApiPropertyOptional({ default: 5, description: 'Hits per group' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(25)
  limit?: number;
}
