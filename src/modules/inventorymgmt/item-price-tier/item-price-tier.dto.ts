import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNumberString, IsOptional, ValidateNested } from 'class-validator';
import { PRICE_BASES, PriceBasis } from './item-price-tier.util';

/** One quantity break: "T2 · Qty ≥ 10 · ₹132.00" or "T2 · Qty ≥ 10 · 9% off MRP". */
export class PriceTierDto {
  @ApiProperty({ example: '10', description: 'Tier applies when the line quantity is at least this' })
  @IsNumberString()
  min_qty!: string;

  @ApiProperty({ enum: PRICE_BASES, description: '"₹ Sale Rate" or "% Markdown off MRP"' })
  @IsIn(PRICE_BASES)
  price_basis!: PriceBasis;

  @ApiPropertyOptional({ example: '132.00', description: 'Required when price_basis = sale_rate' })
  @IsOptional()
  @IsNumberString()
  sale_rate?: string;

  @ApiPropertyOptional({ example: '9.0', description: 'Required when price_basis = markdown_pct (needs an item MRP)' })
  @IsOptional()
  @IsNumberString()
  markdown_pct?: string;
}

/** Replaces all tiers of an item; an empty list removes tier pricing. */
export class ReplacePriceTiersDto {
  @ApiProperty({ type: [PriceTierDto] })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PriceTierDto)
  tiers!: PriceTierDto[];
}
