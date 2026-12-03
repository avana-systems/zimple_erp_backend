import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateModeOfPaymentDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  mop_name!: string;

  @ApiProperty({enum: ['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'other']})
  @IsIn(['cash', 'card', 'upi', 'wallet', 'bank', 'credit_note', 'credit', 'other'])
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
}

export class UpdateModeOfPaymentDto extends PartialType(CreateModeOfPaymentDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
