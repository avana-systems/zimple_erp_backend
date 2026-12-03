import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';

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

  @ApiPropertyOptional({ example: '+919845012345' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  whatsapp?: string;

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
