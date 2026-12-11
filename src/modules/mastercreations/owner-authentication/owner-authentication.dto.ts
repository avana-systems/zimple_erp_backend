import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { MOBILE_OTP_CHANNELS, MobileOtpChannel } from '../../../config/sms.config';
import { IsPassword } from '../../../common/auth/password.decorator';
import { USERNAME_PATTERN, USERNAME_RULES } from '../../../common/utils/username.util';

const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const collapse = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value);

/** Owner Registration screen (step 1 of 2). The plan picked on the header is sent with step 2. */
export class SignupDto {
  @ApiProperty({ example: 'Vikram Malhotra', description: 'Full name; split into first_name / last_name at the first space' })
  @Transform(collapse)
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 'vikram', description: USERNAME_RULES })
  @Transform(trimLower)
  @Matches(USERNAME_PATTERN, { message: `username must be ${USERNAME_RULES}` })
  username!: string;

  @ApiProperty({ example: 'vikram@company.com' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ example: 'India', default: 'India', description: 'Country / Region' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  country?: string;

  @ApiProperty({ example: '+91 98765 43210', description: 'Mobile with country code (+91…), or a 10-digit Indian number' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  mobile!: string;

  @ApiPropertyOptional({ default: true, description: '"WhatsApp number is same as mobile" checkbox; saved on the account' })
  @IsOptional()
  @IsBoolean()
  is_whatsapp_same?: boolean;

  @ApiPropertyOptional({
    example: '+91 98765 00000',
    description: 'Required when is_whatsapp_same is false. When true the mobile number is used instead (a number sent anyway must still be valid)',
  })
  @ValidateIf((o: SignupDto) => o.is_whatsapp_same === false || o.whatsapp_number !== undefined)
  @Matches(/^\+?[\d\s-]{8,20}$/, { message: 'whatsapp_number is required when is_whatsapp_same is false, as a phone number' })
  whatsapp_number?: string;

  @IsPassword('Password')
  password!: string;

  @ApiProperty({ example: true, description: 'Terms of Service, Privacy Policy and SMS/WhatsApp business alerts' })
  @Equals(true, { message: 'You must accept the Terms of Service and Privacy Policy' })
  accept_terms!: boolean;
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
  @ApiProperty({ example: 'vikram@company.com', description: 'Email, mobile number or username' })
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
  @ApiProperty({ example: 'owner@example.com', description: 'Email (code by email) or mobile (code over WhatsApp and/or SMS)' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @ApiPropertyOptional({
    enum: MOBILE_OTP_CHANNELS,
    description:
      'Mobile identifiers only: send the code on this channel ("Send on WhatsApp" / "Send by SMS"). Omitted = server default (WhatsApp first, SMS if WhatsApp fails). WhatsApp goes to the WhatsApp number of the account.',
  })
  @IsOptional()
  @IsIn(MOBILE_OTP_CHANNELS)
  via?: MobileOtpChannel;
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
