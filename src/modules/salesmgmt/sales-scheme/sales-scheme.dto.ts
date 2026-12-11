import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { COUPON_DISCOUNT_TYPES, SCHEME_BENEFIT_TYPES, SCHEME_TARGET_TYPES, SCHEME_TYPES } from './sales-scheme.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class SchemeTargetDto {
  @ApiProperty({ enum: SCHEME_TARGET_TYPES }) @IsIn(SCHEME_TARGET_TYPES) target_type!: (typeof SCHEME_TARGET_TYPES)[number];
  @ApiProperty({ format: 'uuid' }) @IsUUID() target_id!: string;
  @ApiPropertyOptional({ enum: ['buy', 'get'], default: 'buy', description: "'get' = the free items of a buy_x_get_y" })
  @IsOptional()
  @IsIn(['buy', 'get'])
  applies_to?: 'buy' | 'get';
}

/** POS scheme: "Buy 2 @ ₹50", "Buy 2 Save ₹6", "Buy 2 Get 1", "10% off Dettol", "₹100 off above ₹2,000". */
export class CreateSalesSchemeDto {
  @ApiProperty({ example: 'Tata Salt 2 for 50' }) @Transform(trim) @IsString() @IsNotEmpty() @MaxLength(120) scheme_name!: string;
  @ApiPropertyOptional({ example: 'Buy 2 Save ₹6', description: 'Printed under the bill line' }) @IsOptional() @IsString() @MaxLength(60) scheme_label?: string;
  @ApiProperty({ enum: SCHEME_TYPES }) @IsIn(SCHEME_TYPES) scheme_type!: (typeof SCHEME_TYPES)[number];
  @ApiProperty({ enum: SCHEME_BENEFIT_TYPES }) @IsIn(SCHEME_BENEFIT_TYPES) benefit_type!: (typeof SCHEME_BENEFIT_TYPES)[number];
  @ApiPropertyOptional({ example: '50.00', description: 'Set price, amount off, or percent off; 0 / omitted for free' }) @IsOptional() @IsNumberString() benefit_value?: string;
  @ApiPropertyOptional({ example: '2', description: 'Set size (multi_buy), buy qty (buy_x_get_y), min qty (item_discount)' }) @IsOptional() @IsNumberString() buy_qty?: string;
  @ApiPropertyOptional({ example: '1', description: 'Free / discounted qty (buy_x_get_y)' }) @IsOptional() @IsNumberString() get_qty?: string;
  @ApiPropertyOptional({ example: '200.00' }) @IsOptional() @IsNumberString() max_discount?: string;
  @ApiPropertyOptional({ example: '2000.00', description: 'bill_discount threshold' }) @IsOptional() @IsNumberString() min_bill_amount?: string;
  @ApiProperty({ example: '2026-12-01' }) @IsDateString({ strict: true }) valid_from!: string;
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @IsDateString({ strict: true }) valid_to?: string;

  @ApiPropertyOptional({ example: [6, 7], description: 'ISO weekdays 1 = Mon … 7 = Sun; omit for every day' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  days_of_week?: number[];

  @ApiPropertyOptional({ example: '17:00' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/) time_from?: string;
  @ApiPropertyOptional({ example: '21:00' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/) time_to?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Omit for every location' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ example: 'gold' }) @IsOptional() @IsString() @MaxLength(30) customer_tier?: string;
  @ApiPropertyOptional({ example: 0, description: 'Higher wins when schemes overlap' }) @IsOptional() @IsInt() @Min(-100) @Max(100) priority?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) about?: string;

  @ApiPropertyOptional({ type: [SchemeTargetDto], description: 'Omit = every item' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SchemeTargetDto)
  targets?: SchemeTargetDto[];
}

export class UpdateSalesSchemeDto extends PartialType(CreateSalesSchemeDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

export class SalesSchemeQueryDto {
  @ApiPropertyOptional({ enum: SCHEME_TYPES }) @IsOptional() @IsIn(SCHEME_TYPES) scheme_type?: string;
  @ApiPropertyOptional({ enum: ['active', 'inactive', 'live'], description: 'live = active and valid today' })
  @IsOptional()
  @IsIn(['active', 'inactive', 'live'])
  status?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Schemes covering this item' }) @IsOptional() @IsUUID() item_master_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) search?: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @ApiPropertyOptional({ default: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize: number = 50;
}

export class CreateSalesCouponDto {
  @ApiProperty({ example: 'DIWALI100' }) @Transform(upper) @Matches(/^[A-Z0-9_-]{3,30}$/) coupon_code!: string;
  @ApiPropertyOptional({ example: 'Diwali ₹100 off' }) @IsOptional() @IsString() @MaxLength(120) coupon_name?: string;
  @ApiProperty({ enum: COUPON_DISCOUNT_TYPES }) @IsIn(COUPON_DISCOUNT_TYPES) discount_type!: (typeof COUPON_DISCOUNT_TYPES)[number];
  @ApiProperty({ example: '100.00' }) @IsNumberString() discount_value!: string;
  @ApiPropertyOptional({ example: '250.00' }) @IsOptional() @IsNumberString() max_discount?: string;
  @ApiPropertyOptional({ example: '1000.00' }) @IsOptional() @IsNumberString() min_bill_amount?: string;
  @ApiProperty({ example: '2026-12-01' }) @IsDateString({ strict: true }) valid_from!: string;
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @IsDateString({ strict: true }) valid_to?: string;
  @ApiPropertyOptional({ example: 500 }) @IsOptional() @IsInt() @Min(1) usage_limit?: number;
  @ApiPropertyOptional({ example: 1 }) @IsOptional() @IsInt() @Min(1) per_customer_limit?: number;
  @ApiPropertyOptional({ description: 'Only for a selected customer' }) @IsOptional() @IsBoolean() requires_customer?: boolean;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
}

export class UpdateSalesCouponDto extends PartialType(CreateSalesCouponDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

export class SalesCouponQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'inactive', 'live'] }) @IsOptional() @IsIn(['active', 'inactive', 'live']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) search?: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page: number = 1;
  @ApiPropertyOptional({ default: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize: number = 50;
}
