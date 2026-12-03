import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SignupDto {
  @ApiProperty({ example: 'Aditya' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  first_name!: string;

  @ApiPropertyOptional({ example: 'Kumar' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  last_name?: string;

  @ApiProperty({ example: 'owner@example.com' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ example: '9845012345', description: 'Indian 10-digit or +E.164' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobile?: string;

  @IsPassword('Password')
  password!: string;
}

export class VerifyEmailDto {
  @ApiProperty({ example: 'owner@example.com' })
  @Transform(trimLower)
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;

  @ApiPropertyOptional({ example: 'Chrome on Windows' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  device_label?: string;
}

export class ResendOtpDto {
  @ApiProperty({ example: 'owner@example.com' })
  @Transform(trimLower)
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ['email_verification', 'password_reset'] })
  @IsIn(['email_verification', 'password_reset'])
  purpose!: 'email_verification' | 'password_reset';
}

export class LoginDto {
  @ApiProperty({ example: 'owner@example.com', description: 'Email or mobile number' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;

  @ApiPropertyOptional({ example: 'Chrome on Windows' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  device_label?: string;
}

export class LoginMfaDto {
  @ApiProperty({ description: 'mfa_token returned by /auth/login' })
  @IsString()
  @IsNotEmpty()
  mfa_token!: string;

  @ApiProperty({ example: '123456', description: 'Authenticator code or a recovery code' })
  @IsString()
  @Length(6, 12)
  code!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  device_label?: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'owner@example.com', description: 'Email (code by email) or mobile (code by SMS)' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'owner@example.com' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;

  @IsPassword()
  new_password!: string;
}
