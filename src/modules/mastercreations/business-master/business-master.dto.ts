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
  IsObject,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { GSTIN_PATTERN, PAN_PATTERN } from '../../../common/utils/gst.util';
import { CONSTITUTION_VALUES, ConstitutionOfBusiness } from '../legal-entity-master/legal-entity-master.interface';
import {
  BATCH_PICK_RULES,
  COSTING_METHODS,
  INDUSTRY_CATEGORY_VALUES,
  IndustryCategory,
  NEGATIVE_STOCK_POLICIES,
  OFFLINE_STOCK_POLICIES,
  POS_COUNTER_RANGE_VALUES,
  PosCounterRange,
  STOCK_POSTING_POINTS,
} from './business-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/**
 * Business Details screen (step 2 of 2). Creates the business, its legal entity, the GST registration
 * (when there is a GSTIN) and a "Primary Office" location at the registered address.
 */
export class RegisterBusinessDto {
  // ----- plan (header: "Pro Edition … Change Plan") -----

  @ApiProperty({ example: 'growth', description: 'plan_code picked on the Subscription Plan Selection page' })
  @IsString()
  @IsNotEmpty()
  plan_code!: string;

  @ApiPropertyOptional({ enum: ['monthly', 'yearly'], default: 'monthly' })
  @IsOptional()
  @IsIn(['monthly', 'yearly'])
  billing_cycle?: 'monthly' | 'yearly';

  // ----- legal entity -----

  @ApiProperty({ example: 'Agarwal Wholesale & Retail Traders', description: 'Legal / trade name' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  business_name!: string;

  @ApiProperty({ enum: CONSTITUTION_VALUES, example: 'sole_proprietorship' })
  @IsIn(CONSTITUTION_VALUES)
  constitution_of_business!: ConstitutionOfBusiness;

  @ApiProperty({ enum: INDUSTRY_CATEGORY_VALUES, example: 'fmcg_wholesale_grocery' })
  @IsIn(INDUSTRY_CATEGORY_VALUES)
  industry_category!: IndustryCategory;

  // ----- GST -----

  @ApiPropertyOptional({
    default: true,
    description: 'false = "I do not have GSTIN" (unregistered); gstin is then ignored and no GST registration is created',
  })
  @IsOptional()
  @IsBoolean()
  has_gstin?: boolean;

  @ApiPropertyOptional({ example: '27AABCA9821F1ZS', description: 'Required unless has_gstin is false' })
  @ValidateIf((o: RegisterBusinessDto) => o.has_gstin !== false)
  @Transform(upper)
  @Matches(GSTIN_PATTERN, { message: 'gstin must be a valid 15-character GSTIN' })
  gstin?: string;

  @ApiPropertyOptional({ enum: ['regular', 'composition'], default: 'regular' })
  @IsOptional()
  @IsIn(['regular', 'composition'])
  gst_registration_type?: 'regular' | 'composition';

  @ApiPropertyOptional({ default: false, description: 'Enable e-invoicing and e-way bill generation for this GSTIN' })
  @IsOptional()
  @IsBoolean()
  einvoice_ewaybill_enabled?: boolean;

  @ApiProperty({ example: 'AABCA9821F', description: 'Business PAN; must equal GSTIN characters 3–12' })
  @Transform(upper)
  @Matches(PAN_PATTERN, { message: 'pan must be a valid PAN (AAAAA9999A)' })
  pan!: string;

  @ApiProperty({ enum: POS_COUNTER_RANGE_VALUES, example: '2_5' })
  @IsIn(POS_COUNTER_RANGE_VALUES)
  pos_counter_range!: PosCounterRange;

  // ----- registered address -----

  @ApiProperty({ example: 'Shop No. 12, APMC Market Yard, Phase II' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  address1!: string;

  @ApiPropertyOptional({ example: 'Near Vashi Fruit Market', description: 'Locality / landmark' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  address2?: string;

  @ApiProperty({ example: '400705' })
  @Matches(/^[1-9]\d{5}$/, { message: 'pin must be a 6-digit pincode' })
  pin!: string;

  @ApiProperty({ example: 'Navi Mumbai', description: 'City / district' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  city!: string;

  @ApiProperty({ example: '27', description: 'GST state code; must match the first two digits of the GSTIN' })
  @Matches(/^\d{2}$/, { message: 'state_code must be a 2-digit GST state code' })
  state_code!: string;

  // ----- defaults -----

  @ApiPropertyOptional({ example: 'INR', default: 'INR' })
  @IsOptional()
  @Length(3, 3)
  currency_code?: string;

  @ApiPropertyOptional({ example: 'Asia/Kolkata', default: 'Asia/Kolkata' })
  @IsOptional()
  @IsTimeZone()
  time_zone?: string;
}

/** "Save as Draft" on the Business Details screen: any partial form state, stored as-is. */
export class BusinessRegistrationDraftDto {
  @ApiProperty({ type: 'object', additionalProperties: true, example: { business_name: 'Agarwal Wholesale', pin: '400705' } })
  @IsObject()
  draft!: Record<string, unknown>;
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

  @ApiPropertyOptional({ enum: INDUSTRY_CATEGORY_VALUES })
  @IsOptional()
  @IsIn(INDUSTRY_CATEGORY_VALUES)
  industry_category?: IndustryCategory;

  @ApiPropertyOptional({ enum: POS_COUNTER_RANGE_VALUES })
  @IsOptional()
  @IsIn(POS_COUNTER_RANGE_VALUES)
  pos_counter_range?: PosCounterRange;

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
