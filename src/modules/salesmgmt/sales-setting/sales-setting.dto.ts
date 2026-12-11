import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumberString, IsOptional, Matches, Max, Min } from 'class-validator';

export class UpdateSalesSettingDto {
  @ApiPropertyOptional({ description: 'Sale rates include GST' }) @IsOptional() @IsBoolean() price_includes_tax?: boolean;
  @ApiPropertyOptional({ example: '10' }) @IsOptional() @IsNumberString() max_line_discount_pct?: string;
  @ApiPropertyOptional({ example: '10' }) @IsOptional() @IsNumberString() max_bill_discount_pct?: string;
  @ApiPropertyOptional({ example: '1.00', description: '0 = no rounding' }) @IsOptional() @IsNumberString() round_off_to?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allow_credit_sales?: boolean;
  @ApiPropertyOptional({ description: 'Bills need an open cashier shift on the counter' }) @IsOptional() @IsBoolean() require_open_shift?: boolean;
  @ApiPropertyOptional({ example: 'INV' }) @IsOptional() @Matches(/^[A-Z0-9-]{1,10}$/) bill_number_prefix?: string;
  @ApiPropertyOptional({ example: 'SR' }) @IsOptional() @Matches(/^[A-Z0-9-]{1,10}$/) return_number_prefix?: string;
  @ApiPropertyOptional({ example: 'CN' }) @IsOptional() @Matches(/^[A-Z0-9-]{1,10}$/) credit_note_prefix?: string;
  @ApiPropertyOptional({ example: 365 }) @IsOptional() @IsInt() @Min(1) @Max(3650) credit_note_validity_days?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allow_sale_above_mrp?: boolean;
  @ApiPropertyOptional({ description: 'Read weighing-scale labels (prefix + PLU + weight/price + check digit)' }) @IsOptional() @IsBoolean() scale_barcode_enabled?: boolean;
  @ApiPropertyOptional({ example: '21,22' }) @IsOptional() @Matches(/^\d{2}(,\d{2})*$/) scale_barcode_prefixes?: string;
  @ApiPropertyOptional({ example: 5 }) @IsOptional() @IsInt() @Min(4) @Max(6) scale_plu_length?: number;
  @ApiPropertyOptional({ enum: ['weight', 'price'] }) @IsOptional() @IsIn(['weight', 'price']) scale_value_type?: string;
  @ApiPropertyOptional({ example: 3, description: '3 = kg with grams, 2 = rupees with paise' }) @IsOptional() @IsInt() @Min(0) @Max(3) scale_value_decimals?: number;
}

export const SALES_SETTING_EDITABLE = [
  'price_includes_tax',
  'max_line_discount_pct',
  'max_bill_discount_pct',
  'round_off_to',
  'allow_credit_sales',
  'require_open_shift',
  'bill_number_prefix',
  'return_number_prefix',
  'credit_note_prefix',
  'credit_note_validity_days',
  'allow_sale_above_mrp',
  'scale_barcode_enabled',
  'scale_barcode_prefixes',
  'scale_plu_length',
  'scale_value_type',
  'scale_value_decimals',
] as const;
