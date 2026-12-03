import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsTimeZone,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  BATCH_PICK_RULES,
  COSTING_METHODS,
  NEGATIVE_STOCK_POLICIES,
  OFFLINE_STOCK_POLICIES,
  STOCK_POSTING_POINTS,
} from './business-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterBusinessDto {
  @ApiProperty({ example: 'Aditya Traders' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  business_name!: string;

  @ApiProperty({ example: 'growth', description: 'plan_code picked on the Subscription Plan Selection page' })
  @IsString()
  @IsNotEmpty()
  plan_code!: string;

  @ApiPropertyOptional({ enum: ['monthly', 'yearly'], default: 'monthly' })
  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  billing_cycle?: 'monthly' | 'yearly';

  @ApiPropertyOptional({ example: 'INR', default: 'INR' })
  @IsOptional()
  @Length(3, 3)
  currency_code?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata', default: 'Asia/Kolkata' })
  @IsOptional()
  @IsTimeZone()
  time_zone?: string;
}

export class SwitchBusinessDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  business_id!: string;
}

/** Company Setup Wizard step 1: business profile + operating policies (SRD §3.10). */
export class UpdateBusinessProfileDto {
  @ApiPropertyOptional({ example: 'Aditya Traders' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  business_name?: string;

  @ApiPropertyOptional({ example: 'accounts@adityatraders.in' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '9845012345' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiPropertyOptional({ example: '12, MG Road' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address2?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({ example: '560001' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'pin must be 6 digits' })
  pin?: string;

  @ApiPropertyOptional({ example: 'Bengaluru Urban' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  district?: string;

  @ApiPropertyOptional({ example: '29', description: 'GST state code (see /central-data/states)' })
  @IsOptional()
  @Length(2, 2)
  state_code?: string;

  @ApiPropertyOptional({ example: 'India' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @IsOptional()
  @IsTimeZone()
  time_zone?: string;

  @ApiPropertyOptional({ enum: STOCK_POSTING_POINTS })
  @IsOptional()
  @IsIn(STOCK_POSTING_POINTS)
  stock_posting_point?: string;

  @ApiPropertyOptional({ enum: COSTING_METHODS })
  @IsOptional()
  @IsIn(COSTING_METHODS)
  costing_method?: string;

  @ApiPropertyOptional({ enum: BATCH_PICK_RULES })
  @IsOptional()
  @IsIn(BATCH_PICK_RULES)
  batch_pick_rule?: string;

  @ApiPropertyOptional({ enum: NEGATIVE_STOCK_POLICIES })
  @IsOptional()
  @IsIn(NEGATIVE_STOCK_POLICIES)
  negative_stock_policy?: string;

  @ApiPropertyOptional({ enum: OFFLINE_STOCK_POLICIES })
  @IsOptional()
  @IsIn(OFFLINE_STOCK_POLICIES)
  offline_stock_policy?: string;

  @ApiPropertyOptional({ description: 'Use the Common Product Pool' })
  @IsOptional()
  @IsBoolean()
  cpp_enabled?: boolean;

  @ApiPropertyOptional({ description: 'Allow Quick Customer Add at POS' })
  @IsOptional()
  @IsBoolean()
  quick_customer_add?: boolean;
}
