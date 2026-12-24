import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateIf } from 'class-validator';
import { LOCATION_TAGS, LocationTag } from '../location-type/location-type.interface';
import { NEGATIVE_STOCK_POLICIES } from './location-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const bool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const PHONE = /^\+?[\d\s-]{8,20}$/;

/**
 * Branch Creation & Edit screen: 1 basic information, 2 contact details, 3 address & geography, 4 tax & statutory.
 * Phones are stored as E.164 (+91…).
 */
export class CreateLocationMasterDto {
  // ----- 1. Basic Information -----

  @ApiProperty({ example: 'Primary Office - Mumbai', description: 'Branch / location name; unique in the business' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  location_name!: string;

  @ApiProperty({ format: 'uuid', description: 'location_type id (GET /location-types)' })
  @IsUUID()
  location_type_id!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Legal entity that owns the branch. Optional: taken from the PAN of gstin, else the only active legal entity (required when there are several)',
  })
  @IsOptional()
  @IsUUID()
  legal_entity_master_id?: string;

  // ----- 2. Contact Details -----

  @ApiPropertyOptional({ example: 'mumbai.hq@zimpleerp.in' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+91 9820145678' })
  @IsOptional()
  @Matches(PHONE, { message: 'phone must be a phone number' })
  phone?: string;

  @ApiPropertyOptional({ default: false, description: 'WhatsApp "Same as phone": whatsapp copies phone (and follows it on later edits)' })
  @IsOptional()
  @IsBoolean()
  is_whatsapp_same?: boolean;

  @ApiPropertyOptional({ example: '+91 9820145678', description: 'Ignored when is_whatsapp_same is true' })
  @IsOptional()
  @Matches(PHONE, { message: 'whatsapp must be a phone number' })
  whatsapp?: string;

  // ----- 3. Address & Geography -----

  @ApiPropertyOptional({ example: 'Level 8, Maker Chambers IV, Nariman Point' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({ example: 'Mumbai' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({ example: '400021', description: 'GET /pincodes/:pincode fills city / district / state when a provider is connected' })
  @IsOptional()
  @Matches(/^[1-9]\d{5}$/, { message: 'pin must be a 6-digit PIN code' })
  pin?: string;

  @ApiPropertyOptional({ example: 'Mumbai City' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  district?: string;

  @ApiPropertyOptional({ example: '27', description: 'GST state code. Required without a GSTIN; must match it otherwise' })
  @IsOptional()
  @Matches(/^\d{2}$/, { message: 'state_code must be a 2-digit GST state code' })
  state_code?: string;

  @ApiPropertyOptional({ example: 'India', default: 'India' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(60)
  country?: string;

  // ----- 4. Tax & Statutory Details -----

  @ApiPropertyOptional({
    example: '27AAACZ1234F1Z5',
    description:
      'GSTIN the branch bills under. An existing registration of the business is reused; a new GSTIN is registered under the legal entity ' +
      '(its PAN must match). Send "" to bill without a GSTIN. Use this or gst_registration_id',
  })
  @ValidateIf((o: CreateLocationMasterDto) => !!o.gstin)
  @Transform(upper)
  @Matches(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, { message: 'gstin must be a 15-character GSTIN' })
  gstin?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'GST registration to bill under (same legal entity and state); alternative to gstin' })
  @IsOptional()
  @IsUUID()
  gst_registration_id?: string;

  @ApiPropertyOptional({ example: 'AAACZ1234F', description: "Checked against the GSTIN's and the legal entity's PAN; not stored on the branch" })
  @IsOptional()
  @Transform(upper)
  @Matches(/^[A-Z]{5}[0-9]{4}[A-Z]$/, { message: 'pan must be a 10-character PAN' })
  pan?: string;

  @ApiPropertyOptional({ enum: NEGATIVE_STOCK_POLICIES, description: 'Overrides the business policy' })
  @IsOptional()
  @IsIn(NEGATIVE_STOCK_POLICIES)
  negative_stock_policy?: string;
}

export class UpdateLocationMasterDto extends PartialType(OmitType(CreateLocationMasterDto, ['legal_entity_master_id'] as const)) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

/** Branch list ("Filter branches…"). */
export class LocationQueryDto {
  @ApiPropertyOptional({ description: 'Name, city, PIN, GSTIN, type name or code' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_type_id?: string;

  @ApiPropertyOptional({ enum: LOCATION_TAGS })
  @IsOptional()
  @IsIn(LOCATION_TAGS)
  location_tag?: LocationTag;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  is_active?: boolean;
}
