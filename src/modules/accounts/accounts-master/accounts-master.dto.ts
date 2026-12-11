import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PAN_PATTERN } from '../../../common/utils/gst.util';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

/** Ledger account fields (client AccountsMaster, acc_* names). */
export class CreateAccountsMasterDto {
  @ApiProperty({ example: 'Sharma Distributors' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  acc_name!: string;

  @ApiProperty({ format: 'uuid', description: 'accounts_group id' })
  @IsUUID()
  accounts_group_id!: string;

  @ApiPropertyOptional({ default: true, description: 'Track outstanding bill by bill' })
  @IsOptional()
  @IsBoolean()
  acc_bill_wise?: boolean;

  @ApiPropertyOptional({ example: 30, description: 'Credit days' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  acc_cred_period?: number;

  @ApiPropertyOptional({ example: '500000.00' })
  @IsOptional()
  @IsNumberString()
  acc_cred_limit?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  acc_add1?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  acc_add2?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  acc_city?: string;

  @ApiPropertyOptional({ example: '560001' })
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'acc_pincode must be 6 digits' })
  acc_pincode?: string;

  @ApiPropertyOptional({ example: '29', description: 'GST state code; taken from the GSTIN when that is given' })
  @IsOptional()
  @Length(2, 2)
  acc_state_code?: string;

  @ApiPropertyOptional({ example: '29AAGCB7383J1Z4', description: 'Validated; sets state and PAN' })
  @IsOptional()
  @Transform(upper)
  @Length(15, 15)
  acc_gstin?: string;

  @ApiPropertyOptional({ example: 'AAGCB7383J' })
  @IsOptional()
  @Transform(upper)
  @Matches(PAN_PATTERN, { message: 'acc_pan must be a valid PAN' })
  acc_pan?: string;

  @ApiPropertyOptional({ example: '9845012345' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  acc_mob?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(15)
  acc_phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  acc_email?: string;

  @ApiPropertyOptional({ example: 'Key FMCG Distributor', description: 'Supplier tier shown on purchase screens' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  acc_supplier_tier?: string;

  @ApiPropertyOptional({ example: '0.00', description: 'Opening balance' })
  @IsOptional()
  @IsNumberString()
  acc_opp_bal?: string;

  @ApiPropertyOptional({ enum: ['Dr', 'Cr'], default: 'Cr' })
  @IsOptional()
  @IsIn(['Dr', 'Cr'])
  acc_opp_bal_type?: 'Dr' | 'Cr';
}

export class UpdateAccountsMasterDto extends PartialType(CreateAccountsMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

/** Distributor / Supplier Master: an account placed in Sundry Creditors automatically. */
export class CreateSupplierDto extends OmitType(CreateAccountsMasterDto, ['accounts_group_id'] as const) {}

export class AccountsMasterQueryDto {
  @ApiPropertyOptional({ example: 'sundry_creditors', description: 'Filter by seeded group key' })
  @IsOptional()
  @IsString()
  group_key?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  accounts_group_id?: string;

  @ApiPropertyOptional({ description: 'Matches name, GSTIN or mobile' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  is_active?: boolean;
}
