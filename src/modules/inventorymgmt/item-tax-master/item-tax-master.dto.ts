import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsNumberString, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemTaxMasterDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  item_tax_name!: string;

  @ApiProperty({description: 'e.g. GST18'})
  @IsString()
  @MaxLength(20)
  item_tax_symbol!: string;

  @ApiProperty({description: 'Total GST %'})
  @IsNumberString()
  item_tax_rate!: string;

  @ApiPropertyOptional({description: 'Cess %'})
  @IsOptional()
  @IsNumberString()
  item_cess_rate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemTaxMasterDto extends PartialType(CreateItemTaxMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
