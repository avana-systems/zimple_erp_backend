import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumberString, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class UpdateSalesSettingDto {
  @ApiPropertyOptional({ description: 'Sale rates include GST' }) @IsOptional() @IsBoolean() price_includes_tax?: boolean;
  @ApiPropertyOptional({ example: '10' }) @IsOptional() @IsNumberString() max_line_discount_pct?: string;
  @ApiPropertyOptional({ example: '10' }) @IsOptional() @IsNumberString() max_bill_discount_pct?: string;
  @ApiPropertyOptional({ example: '1.00', description: '0 = no rounding' }) @IsOptional() @IsNumberString() round_off_to?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allow_credit_sales?: boolean;
  @ApiPropertyOptional({ description: 'Bills need an open cashier shift on the counter' }) @IsOptional() @IsBoolean() require_open_shift?: boolean;
  @ApiPropertyOptional({ example: 'INV', description: 'Up to 4 characters: numbers are <PREFIX>/26-27/00001, at most the 16 characters an e-invoice allows' }) @IsOptional() @Matches(/^[A-Z][A-Z0-9-]{0,3}$/, { message: 'bill_number_prefix must be 1-4 characters (A-Z, 0-9, -), starting with a letter' }) bill_number_prefix?: string;
  @ApiPropertyOptional({ example: 'SR', description: 'Up to 4 characters: numbers are <PREFIX>/26-27/00001, at most the 16 characters an e-invoice allows' }) @IsOptional() @Matches(/^[A-Z][A-Z0-9-]{0,3}$/, { message: 'return_number_prefix must be 1-4 characters (A-Z, 0-9, -), starting with a letter' }) return_number_prefix?: string;
  @ApiPropertyOptional({ example: 'CN' }) @IsOptional() @Matches(/^[A-Z0-9-]{1,10}$/) credit_note_prefix?: string;
  @ApiPropertyOptional({ example: 365 }) @IsOptional() @IsInt() @Min(1) @Max(3650) credit_note_validity_days?: number;
  @ApiPropertyOptional({ example: 14, description: 'Default quotation validity: valid until = quotation date + this many days' }) @IsOptional() @IsInt() @Min(1) @Max(365) quotation_validity_days?: number;
  @ApiPropertyOptional({ example: 'Prices valid for 14 days. Delivery within 3 business days.', description: 'Default terms & notes for a new quotation' }) @IsOptional() @IsString() @MaxLength(1000) quotation_terms?: string;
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
  'quotation_validity_days',
  'quotation_terms',
  'allow_sale_above_mrp',
  'scale_barcode_enabled',
  'scale_barcode_prefixes',
  'scale_plu_length',
  'scale_value_type',
  'scale_value_decimals',
] as const;
