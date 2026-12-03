import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';
import { EMPLOYMENT_TYPES, GENDERS } from './employee-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Fields of the Employee Creation page (client EmployeeMaster). Phones accept 10-digit Indian or +E.164. */
export class CreateEmployeeMasterDto {
  @ApiProperty({ example: 'Ravi' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  first_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  middle_name?: string;

  @ApiPropertyOptional({ example: 'Shankar' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  last_name?: string;

  @ApiPropertyOptional({ example: '9845012345' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  mobile?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiPropertyOptional({ example: 'ravi@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '1995-06-15' })
  @IsOptional()
  @IsDateString({ strict: true })
  date_of_birth?: string;

  @ApiPropertyOptional({ enum: GENDERS })
  @IsOptional()
  @IsIn(GENDERS)
  gender?: (typeof GENDERS)[number];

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
  @MaxLength(500)
  current_address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  spouse_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  spouse_mobile_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  father_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  father_mobile_number?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  mother_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  mother_mobile_number?: string;

  @ApiProperty({ example: 'ravi.s', description: 'Staff login, unique within the business' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[a-z0-9._-]{3,50}$/, { message: 'username must be 3-50 characters: letters, digits, . _ -' })
  username!: string;

  @IsPassword('Initial password')
  password!: string;

  @ApiPropertyOptional({ example: 'State Bank of India' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bank_name?: string;

  @ApiPropertyOptional({ example: 'Ravi Shankar' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  bank_acc_name?: string;

  @ApiPropertyOptional({ example: '123456789012', description: 'Stored encrypted; only the last 4 digits are shown' })
  @IsOptional()
  @Matches(/^\d{9,18}$/, { message: 'bank_acc_num must be 9-18 digits' })
  bank_acc_num?: string;

  @ApiPropertyOptional({ example: 'SBIN0001234' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, { message: 'bank_ifsc_code must be a valid IFSC' })
  bank_ifsc_code?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Home location (location_master id)' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ example: 'Sales' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  department?: string;

  @ApiPropertyOptional({ example: 'Cashier' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  designation?: string;

  @ApiPropertyOptional({ enum: EMPLOYMENT_TYPES })
  @IsOptional()
  @IsIn(EMPLOYMENT_TYPES)
  employment_type?: (typeof EMPLOYMENT_TYPES)[number];

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @IsDateString({ strict: true })
  joining_date?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Reporting manager (employee_master id)' })
  @IsOptional()
  @IsUUID()
  reporting_to_id?: string;

  @ApiPropertyOptional({ type: [String], description: 'role_master ids to grant at all locations' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  role_master_ids?: string[];
}

export class UpdateEmployeeMasterDto extends PartialType(
  OmitType(CreateEmployeeMasterDto, ['username', 'password', 'role_master_ids'] as const),
) {
  @ApiPropertyOptional({ enum: ['active', 'inactive'], description: 'Inactive blocks login; use /exit for leavers' })
  @IsOptional()
  @IsIn(['active', 'inactive'])
  status?: 'active' | 'inactive';
}

export class ResetEmployeePasswordDto {
  @IsPassword()
  new_password!: string;
}

export class ExitEmployeeDto {
  @ApiProperty({ example: '2026-12-31' })
  @IsDateString({ strict: true })
  exit_date!: string;
}
