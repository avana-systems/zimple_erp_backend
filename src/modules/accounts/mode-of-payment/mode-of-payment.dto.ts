import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateModeOfPaymentDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  mop_name!: string;

  @ApiProperty({enum: ['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'loyalty_points', 'other']})
  @IsIn(['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'loyalty_points', 'other'])
  mop_type!: string;

  @ApiPropertyOptional({description: 'Ledger account the money lands in'})
  @IsOptional()
  @IsUUID()
  mop_account_id?: string;

  @ApiPropertyOptional({description: 'Card / wallet commission %'})
  @IsOptional()
  @IsNumberString()
  mop_commission_rate?: string;

  @ApiPropertyOptional({description: 'Ledger for the commission'})
  @IsOptional()
  @IsUUID()
  mop_commission_ledger_id?: string;

  @ApiPropertyOptional({ example: 'store@okhdfcbank', description: 'UPI ID for the dynamic QR at the POS (upi type)' })
  @IsOptional()
  @Matches(/^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}$/)
  mop_upi_vpa?: string;

  @ApiPropertyOptional({ example: 'LoKa Mart CP' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  mop_upi_payee_name?: string;

  @ApiPropertyOptional({ example: 'HDFC Bank', description: 'Bank type: printed on proformas ("Bank Details & UPI QR")' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  mop_bank_name?: string;

  @ApiPropertyOptional({ example: 'LoKa Mart Pvt Ltd' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  mop_bank_account_name?: string;

  @ApiPropertyOptional({ example: '50200012345678' })
  @IsOptional()
  @Matches(/^[0-9A-Za-z]{6,34}$/, { message: 'mop_bank_account_no must be 6-34 letters / digits' })
  mop_bank_account_no?: string;

  @ApiPropertyOptional({ example: 'HDFC0001234' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{4}0[A-Z0-9]{6}$/, { message: 'mop_bank_ifsc must be a valid IFSC (e.g. HDFC0001234)' })
  mop_bank_ifsc?: string;

  @ApiPropertyOptional({ example: 'Connaught Place, New Delhi' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  mop_bank_branch?: string;

  @ApiPropertyOptional({ default: false, description: 'Print these bank / UPI details on proformas' })
  @IsOptional()
  @IsBoolean()
  mop_print_on_documents?: boolean;
}

export class UpdateModeOfPaymentDto extends PartialType(CreateModeOfPaymentDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
