import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayUnique, IsArray, IsBoolean, IsNotEmpty, IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateRoleMasterDto {
  @ApiProperty({ example: 'Cashier' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  role_name!: string;

  @ApiProperty({ example: ['settings.business.view'], description: 'central_data_permission codes' })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permission_codes!: string[];

  @ApiPropertyOptional({ example: '5.0000', description: 'Max discount % per line' })
  @IsOptional()
  @IsNumberString()
  max_line_discount_pct?: string;

  @ApiPropertyOptional({ example: '10.0000', description: 'Max discount % per bill' })
  @IsOptional()
  @IsNumberString()
  max_bill_discount_pct?: string;

  @ApiPropertyOptional({ example: '2000.00' })
  @IsOptional()
  @IsNumberString()
  max_refund_amount?: string;

  @ApiPropertyOptional({ example: '500.00' })
  @IsOptional()
  @IsNumberString()
  max_cash_payout?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  can_override_price?: boolean;
}
