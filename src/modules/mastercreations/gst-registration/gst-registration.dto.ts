import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { GST_REGISTRATION_TYPES, GstRegistrationType } from './gst-registration.interface';

export class CreateGstRegistrationDto {
  @ApiProperty({ example: '29AAGCB7383J1Z4', description: 'State code (first 2 digits) and PAN are read from the GSTIN' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Length(15, 15)
  gstin!: string;

  @ApiPropertyOptional({ enum: GST_REGISTRATION_TYPES, default: 'regular' })
  @IsOptional()
  @IsIn(GST_REGISTRATION_TYPES)
  registration_type?: GstRegistrationType;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  einvoice_enabled?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  ewaybill_enabled?: boolean;

  @ApiProperty({ example: '2026-04-01' })
  @IsDateString({ strict: true })
  effective_from!: string;
}

export class UpdateGstRegistrationDto {
  @ApiPropertyOptional({ enum: GST_REGISTRATION_TYPES })
  @IsOptional()
  @IsIn(GST_REGISTRATION_TYPES)
  registration_type?: GstRegistrationType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  einvoice_enabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ewaybill_enabled?: boolean;

  @ApiPropertyOptional({ example: '2027-03-31', description: 'Set to close the registration (also deactivates it)' })
  @IsOptional()
  @IsDateString({ strict: true })
  effective_to?: string;
}
