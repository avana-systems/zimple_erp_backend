import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateSalesAgentMasterDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sales_agent_name!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(16)
  sales_agent_phone?: string;

  @ApiPropertyOptional({description: 'Commission %'})
  @IsOptional()
  @IsNumberString()
  commission_pct?: string;

  @ApiPropertyOptional({enum: ['taxable', 'net'], description: 'Commission on taxable value or bill amount'})
  @IsOptional()
  @IsIn(['taxable', 'net'])
  commission_basis?: string;

  @ApiPropertyOptional({description: 'Linked staff member'})
  @IsOptional()
  @IsUUID()
  employee_master_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateSalesAgentMasterDto extends PartialType(CreateSalesAgentMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
