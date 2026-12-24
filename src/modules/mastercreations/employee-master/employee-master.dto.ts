import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';
import { EMPLOYEE_DOCUMENT_KINDS, EMPLOYEE_DOCUMENT_TYPES, EMPLOYMENT_TYPES, EmployeeDocumentKind, EmployeeDocumentType, GENDERS } from './employee-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/**
 * Add / Edit Employee screen (client EmployeeMaster): 1 personal & contact, 2 address, 3 family (optional),
 * 4 system access & branch, 5 bank & payroll; 6 documents go to POST /employee-masters/:id/documents after saving.
 * Required fields follow the screen's asterisks, except bank details (optional for now, tracked by bank_details_complete). Phones accept 10-digit Indian or +E.164.
 */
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

  @ApiProperty({ example: 'Sharma' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  last_name!: string;

  @ApiProperty({ example: '9876543210' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  mobile!: string;

  @ApiPropertyOptional({ default: false, description: 'WhatsApp "Same as mobile": whatsapp copies mobile (and follows it on later edits)' })
  @IsOptional()
  @IsBoolean()
  is_whatsapp_same?: boolean;

  @ApiPropertyOptional({ example: '9876543210', description: 'Ignored when is_whatsapp_same is true' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiProperty({ example: 'rahul.sharma@zimple.in' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '1995-06-15', description: 'In the past; the employee must be at least 14' })
  @IsDateString({ strict: true })
  date_of_birth!: string;

  @ApiProperty({ enum: GENDERS })
  @IsIn(GENDERS)
  gender!: (typeof GENDERS)[number];

  @ApiProperty({ example: 'Flat 12, Shanti Niwas, LBS Road, Ghatkopar West', description: 'Permanent address' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  address!: string;

  @ApiProperty({ example: 'Mumbai' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  city!: string;

  @ApiProperty({ example: '400086' })
  @Matches(/^[1-9]\d{5}$/, { message: 'pin must be a 6-digit PIN code' })
  pin!: string;

  @ApiPropertyOptional({ default: false, description: '"Same as permanent address": current_address copies address (and follows it)' })
  @IsOptional()
  @IsBoolean()
  is_current_address_same?: boolean;

  @ApiPropertyOptional({ description: 'Current residential address; required unless is_current_address_same is true' })
  @ValidateIf((o: CreateEmployeeMasterDto) => o.is_current_address_same !== true || o.current_address !== undefined)
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'current_address is required unless is_current_address_same is true' })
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

  // ----- 5. Bank & Payroll: optional for now; employees without all four show bank_details_complete=false -----

  @ApiPropertyOptional({ example: 'HDFC Bank' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  bank_name?: string;

  @ApiPropertyOptional({ example: 'Rahul Sharma', description: 'As per bank passbook' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  bank_acc_name?: string;

  @ApiPropertyOptional({ example: '50100234567890', description: 'Stored encrypted; only the last 4 digits are shown' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\s/g, '') : value))
  @Matches(/^\d{9,18}$/, { message: 'bank_acc_num must be 9-18 digits' })
  bank_acc_num?: string;

  @ApiPropertyOptional({ example: 'HDFC0000240' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, { message: 'bank_ifsc_code must be a valid IFSC' })
  bank_ifsc_code?: string;

  @ApiProperty({ format: 'uuid', description: '"Assigned Location / Branch" (location_master id)' })
  @IsUUID()
  location_master_id!: string;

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

/** Employee Directory ("Filter employees…"). */
export class EmployeeQueryDto {
  @ApiPropertyOptional({ description: 'Name, username, mobile, designation, location name or code' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  search?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ enum: ['active', 'inactive', 'exited'] })
  @IsOptional()
  @IsIn(['active', 'inactive', 'exited'])
  status?: 'active' | 'inactive' | 'exited';

  @ApiPropertyOptional({ description: 'false = employees still missing bank name, holder, account number or IFSC' })
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  bank_details_complete?: boolean;
}

export class UsernameCheckDto {
  @ApiProperty({ example: 'rahul.sharma' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'On an edit: the employee whose own username this is' })
  @IsOptional()
  @IsUUID()
  employee_master_id?: string;
}

/** Multipart fields sent with the file ("file") on POST /employee-masters/:id/documents. */
export class UploadEmployeeDocumentDto {
  @ApiProperty({ enum: EMPLOYEE_DOCUMENT_TYPES, description: 'ID Proof, Address Proof or Bank Passbook Front Page' })
  @IsIn(EMPLOYEE_DOCUMENT_TYPES)
  document_type!: EmployeeDocumentType;

  @ApiPropertyOptional({ enum: EMPLOYEE_DOCUMENT_KINDS, example: 'aadhaar' })
  @IsOptional()
  @IsIn(EMPLOYEE_DOCUMENT_KINDS)
  document_kind?: EmployeeDocumentKind;
}

export class EmployeeDraftQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only drafts editing this employee' })
  @IsOptional()
  @IsUUID()
  employee_master_id?: string;
}

export class SaveEmployeeDraftDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Employee being edited; leave out for a new employee' })
  @IsOptional()
  @IsUUID()
  employee_master_id?: string;

  @ApiPropertyOptional({ example: 'Rahul Sharma', description: 'Label in the drafts list; defaults to the typed name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The form as typed (same field names as POST /employee-masters). password and bank_acc_num are dropped, never stored',
    example: { first_name: 'Rahul', last_name: 'Sharma', mobile: '9876543210' },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateEmployeeDraftDto {
  @ApiPropertyOptional({ example: 'Rahul Sharma' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Replaces the stored form (password / bank_acc_num dropped)' })
  @IsObject()
  payload!: Record<string, unknown>;
}
