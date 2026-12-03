import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsStrongPassword, MaxLength } from 'class-validator';

export const PASSWORD_RULES = '8–72 characters with an uppercase letter, a lowercase letter, a number and a symbol';

/**
 * Platform password policy (SRD §3.10 "Password and MFA policies").
 * Max 72 because bcrypt ignores bytes beyond that. Business-configurable policies come in a later phase.
 */
export const IsPassword = (description = 'New password') =>
  applyDecorators(
    ApiProperty({ description: `${description} — ${PASSWORD_RULES}`, example: 'S3cure!Pass' }),
    IsStrongPassword(
      { minLength: 8, minLowercase: 1, minUppercase: 1, minNumbers: 1, minSymbols: 1 },
      { message: `Password must be ${PASSWORD_RULES}` },
    ),
    MaxLength(72),
  );
