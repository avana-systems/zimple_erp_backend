import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Customer (client CustomerMaster). */
export class CreateCustomerMasterDto {
  @ApiProperty({ example: 'Lakshmi Stores' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  customer_name!: string;

  @ApiPropertyOptional({ example: '9845012345', description: 'Unique in the business; stored as +91…' })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  customer_phone?: string;

  @ApiPropertyOptional({ example: '9845012345' }) @IsOptional() @IsString() @MaxLength(16) customer_whatsapp?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(220) customer_add1?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) customer_add2?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) customer_city?: string;
  @ApiPropertyOptional({ example: '560041' }) @IsOptional() @Matches(/^\d{6}$/) customer_pincode?: string;
  @ApiPropertyOptional({ example: '29', description: 'Derived from the GSTIN when given' }) @IsOptional() @Matches(/^\d{2}$/) customer_state_code?: string;
  @ApiPropertyOptional({ example: '29AAPFU0939F1ZR', description: 'B2B customers; drives inter-state GST' }) @IsOptional() @IsString() @MaxLength(15) customer_gstin?: string;
  @ApiPropertyOptional({ example: '12.9308107' }) @IsOptional() @IsNumberString() customer_glos_lat?: string;
  @ApiPropertyOptional({ example: '77.5838302' }) @IsOptional() @IsNumberString() customer_glos_lang?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() customer_email?: string;
  @ApiPropertyOptional({ enum: ['retail', 'wholesale', 'b2b'], default: 'retail' }) @IsOptional() @IsIn(['retail', 'wholesale', 'b2b']) customer_type?: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() customer_allow_credit?: boolean;
  @ApiPropertyOptional({ example: '25000.00' }) @IsOptional() @IsNumberString() customer_credit_limit?: string;
  @ApiPropertyOptional({ example: 15 }) @IsOptional() @IsInt() @Min(0) @Max(365) customer_credit_days?: number;
  @ApiPropertyOptional({ example: '1990-05-14' }) @IsOptional() @IsDateString({ strict: true }) customer_birthdate?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) customer_anniversary?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Home store' }) @IsOptional() @IsUUID() customer_location_id?: string;
}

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
  @ApiPropertyOptional({ enum: ['retail', 'wholesale', 'b2b'] }) @IsOptional() @IsIn(['retail', 'wholesale', 'b2b']) customer_type?: string;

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
