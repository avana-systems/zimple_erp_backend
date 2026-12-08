import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';
import { USERNAME_PATTERN, USERNAME_RULES } from '../../../common/utils/username.util';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Owner profile fields (client OwnerMaster). Email and mobile change through verification, not here. */
export class UpdateOwnerProfileDto {
  @ApiPropertyOptional({ example: 'Aditya' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  first_name?: string;

  @ApiPropertyOptional({ example: 'Kumar' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  last_name?: string;

  @ApiPropertyOptional({ example: 'vikram', description: USERNAME_RULES })
  @IsOptional()
  @Transform(trimLower)
  @Matches(USERNAME_PATTERN, { message: `username must be ${USERNAME_RULES}` })
  username?: string;

  @ApiPropertyOptional({ description: '"WhatsApp number is same as mobile". true copies the mobile number into WhatsApp' })
  @IsOptional()
  @IsBoolean()
  is_whatsapp_same?: boolean;

  @ApiPropertyOptional({
    example: '+91 98765 00000',
    description: 'Required when is_whatsapp_same is false. Sent on its own, it switches is_whatsapp_same off (on if it equals the mobile number)',
  })
  @ValidateIf((o: UpdateOwnerProfileDto) => o.is_whatsapp_same === false || o.whatsapp_number !== undefined)
  @Matches(/^\+?[\d\s-]{8,20}$/, { message: 'whatsapp_number is required when is_whatsapp_same is false, as a phone number' })
  whatsapp_number?: string;

  @ApiPropertyOptional()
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

  @ApiPropertyOptional({ example: 'Karnataka' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  state?: string;

  @ApiPropertyOptional({ example: 'India' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  country?: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  current_password!: string;

  @IsPassword()
  new_password!: string;

  @ApiPropertyOptional({ default: true, description: 'Sign out every other device' })
  @IsOptional()
  @IsBoolean()
  sign_out_other_sessions?: boolean;
}
