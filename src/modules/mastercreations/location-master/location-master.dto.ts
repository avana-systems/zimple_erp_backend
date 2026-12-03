import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { NEGATIVE_STOCK_POLICIES } from './location-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateLocationMasterDto {
  @ApiProperty({ example: 'MG Road Store' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  location_name!: string;

  @ApiProperty({ format: 'uuid', description: 'location_type id' })
  @IsUUID()
  location_type_id!: string;

  @ApiProperty({ format: 'uuid', description: 'legal_entity_master id that owns this location' })
  @IsUUID()
  legal_entity_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'GSTIN this location bills under (same legal entity and state)' })
  @IsOptional()
  @IsUUID()
  gst_registration_id?: string;

  @ApiPropertyOptional({ example: '29', description: 'GST state code; taken from the GSTIN when omitted' })
  @IsOptional()
  @Length(2, 2)
  state_code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+918041234567' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(15)
  whatsapp?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  city?: string;

  @ApiPropertyOptional({ example: '560001' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'pin must be 6 digits' })
  pin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  district?: string;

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
