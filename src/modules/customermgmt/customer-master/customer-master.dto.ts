import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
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
  ValidateIf,
} from 'class-validator';
import { CUSTOMER_TIER_VALUES, CUSTOMER_TYPE_VALUES, CustomerTier, CustomerType } from './customer-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const PHONE = /^\+?[\d\s-]{8,20}$/;
/** Shape only; the GSTIN check digit is verified in the service. */
const GSTIN_OR_UIN = /^[0-9]{2}[A-Z0-9]{13}$/;

/**
 * Create & Edit Customer screen (client CustomerMaster). Sections follow the screen:
 * 01 profile & tax ID, 02 contact channels, 03 billing address, 04 credit, 05 milestones & loyalty.
 */
export class CreateCustomerMasterDto {
  // ----- 01 Customer Profile & Classification -----

  @ApiProperty({ enum: CUSTOMER_TYPE_VALUES, example: 'b2b_wholesale', description: 'B2B Wholesale needs a GSTIN; Institutional / Govt may use a UIN' })
  @IsIn(CUSTOMER_TYPE_VALUES)
  customer_type!: CustomerType;

  @ApiProperty({ example: 'Anjali Agarwal', description: 'Customer / legal trade name, as on the GST certificate' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @ApiPropertyOptional({ example: 'Vikas Sharma', description: 'Authorised signatory or manager' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  customer_contact_person?: string;

  @ApiProperty({ format: 'uuid', description: 'Originating registration location: branch where the customer was first registered' })
  @IsUUID()
  customer_location_id!: string;

  @ApiPropertyOptional({
    example: '07AAACS1429B1Z4',
    description: 'GSTIN, or UIN for Institutional / Govt. Required for B2B Wholesale. Sets customer_state_code',
  })
  @ValidateIf((o: CreateCustomerMasterDto) => o.customer_type === 'b2b_wholesale' || !!o.customer_gstin)
  @Transform(upper)
  @Matches(GSTIN_OR_UIN, { message: 'customer_gstin is required for B2B Wholesale and must be a 15-character GSTIN or UIN' })
  customer_gstin?: string;

  // ----- 02 Communication & Contact Channels -----

  @ApiProperty({ example: '+91 98101 23456', description: 'Primary phone: POS lookup key; unique in the business; stored as +91…' })
  @Matches(PHONE, { message: 'customer_phone must be a phone number' })
  customer_phone!: string;

  @ApiPropertyOptional({ default: true, description: 'WhatsApp "Same as Phone"' })
  @IsOptional()
  @IsBoolean()
  customer_is_whatsapp_same?: boolean;

  @ApiPropertyOptional({ example: '+91 98101 23456', description: 'Required when customer_is_whatsapp_same is false' })
  @ValidateIf((o: CreateCustomerMasterDto) => o.customer_is_whatsapp_same === false || o.customer_whatsapp !== undefined)
  @Matches(PHONE, { message: 'customer_whatsapp is required when customer_is_whatsapp_same is false, as a phone number' })
  customer_whatsapp?: string;

  @ApiPropertyOptional({ example: 'accounts@sharmatraders.in', description: 'Monthly GST ledger statements and digital invoices' })
  @IsOptional()
  @IsEmail()
  customer_email?: string;

  @ApiPropertyOptional({ default: false, description: '"E-Bill Auto": send digital invoices automatically' })
  @IsOptional()
  @IsBoolean()
  customer_ebill_auto?: boolean;

  // ----- 03 Billing Address & Regional Geography -----

  @ApiProperty({ example: 'Shop #14-16, DDA Market' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(220)
  customer_add1!: string;

  @ApiPropertyOptional({ example: 'Block C, Connaught Circus' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  customer_add2?: string;

  @ApiProperty({ example: '110001' })
  @Matches(/^[1-9]\d{5}$/, { message: 'customer_pincode must be a 6-digit pincode' })
  customer_pincode!: string;

  @ApiProperty({ example: 'New Delhi' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  customer_city!: string;

  @ApiPropertyOptional({ example: 'Delhi - Central', description: 'Postal area / district' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  customer_district?: string;

  @ApiPropertyOptional({ example: '07', description: 'Place of supply. Required without a GSTIN/UIN; must match it otherwise' })
  @ValidateIf((o: CreateCustomerMasterDto) => !o.customer_gstin || o.customer_state_code !== undefined)
  @Matches(/^\d{2}$/, { message: 'customer_state_code must be a 2-digit GST state code' })
  customer_state_code?: string;

  @ApiPropertyOptional({ example: '28.6315000' }) @IsOptional() @IsNumberString() customer_glos_lat?: string;
  @ApiPropertyOptional({ example: '77.2167000' }) @IsOptional() @IsNumberString() customer_glos_lang?: string;

  // ----- 04 Credit Management -----

  @ApiPropertyOptional({ default: false, description: 'Allow credit sales. Turning it on creates the credit ledger under Sundry Debtors' })
  @IsOptional()
  @IsBoolean()
  customer_allow_credit?: boolean;

  @ApiPropertyOptional({ example: '300000.00', description: 'Required when customer_allow_credit is true; the POS blocks bills above it' })
  @ValidateIf((o: CreateCustomerMasterDto) => o.customer_allow_credit === true || o.customer_credit_limit !== undefined)
  @Matches(/^\d{1,16}(\.\d{1,2})?$/, { message: 'customer_credit_limit is required for credit customers, as an amount like 300000.00' })
  customer_credit_limit?: string;

  @ApiPropertyOptional({ example: 30, description: 'Credit period / payment terms in days (presets in /customer-masters/options)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  customer_credit_days?: number;

  // ----- 05 Personal Milestones & Loyalty -----

  @ApiPropertyOptional({ example: '1982-08-18' }) @IsOptional() @IsDateString({ strict: true }) customer_birthdate?: string;
  @ApiPropertyOptional({ example: '2008-12-04' }) @IsOptional() @IsDateString({ strict: true }) customer_anniversary?: string;

  @ApiPropertyOptional({ enum: CUSTOMER_TIER_VALUES, default: 'standard', example: 'gold', description: 'Loyalty tier badge (set manually)' })
  @IsOptional()
  @IsIn(CUSTOMER_TIER_VALUES)
  customer_tier?: CustomerTier;
}

/** Every field optional; rules that span fields are checked against the saved customer. */
export class UpdateCustomerMasterDto extends PartialType(CreateCustomerMasterDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

/** Quick Customer Add at the POS: name + phone. */
export class QuickCustomerDto {
  @ApiProperty({ example: 'Ravi' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @ApiProperty({ example: '9845012345' })
  @IsString()
  @MaxLength(16)
  customer_phone!: string;
}

export class CustomerQueryDto {
  @ApiPropertyOptional({ description: 'Name, phone, GSTIN or customer code' }) @IsOptional() @IsString() @MaxLength(60) search?: string;
  @ApiPropertyOptional({ enum: CUSTOMER_TYPE_VALUES, description: 'Directory tab: B2B Wholesale, B2C Retail, Institutional' })
  @IsOptional()
  @IsIn(CUSTOMER_TYPE_VALUES)
  customer_type?: CustomerType;

  @ApiPropertyOptional({ description: 'Directory tab "Credit Active": customers allowed credit' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  credit_active?: boolean;

  @ApiPropertyOptional({ format: 'uuid', description: 'Originating location' })
  @IsOptional()
  @IsUUID()
  customer_location_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}

/** "Place of Supply Rules": origin branch vs the customer's state (or the state from a GSTIN / UIN). */
export class CustomerSupplyTypeQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Originating registration location' })
  @IsUUID()
  location_id!: string;

  @ApiPropertyOptional({ example: '07', description: 'Customer state code; give this or customer_gstin' })
  @ValidateIf((o: CustomerSupplyTypeQueryDto) => !o.customer_gstin || o.state_code !== undefined)
  @Matches(/^\d{2}$/, { message: 'state_code (or customer_gstin) is required, as a 2-digit GST state code' })
  state_code?: string;

  @ApiPropertyOptional({ example: '07AAACS1429B1Z4', description: 'Takes the state from the GSTIN / UIN' })
  @IsOptional()
  @Transform(upper)
  @Matches(GSTIN_OR_UIN, { message: 'customer_gstin must be a 15-character GSTIN or UIN' })
  customer_gstin?: string;
}

export class CustomerAuditQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}

/** Ledger Statement period. Defaults: from = start of the current financial year (1 April), to = today. */
export class CustomerStatementQueryDto {
  @ApiPropertyOptional({ example: '2026-04-01' }) @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional({ example: '2026-12-09' }) @IsOptional() @IsDateString({ strict: true }) to?: string;
}
