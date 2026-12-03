import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNumberString, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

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
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() default_walk_in_customer_id?: string;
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
] as const;
