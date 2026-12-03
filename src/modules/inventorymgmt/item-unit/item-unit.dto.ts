import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemUnitDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  item_unit_name!: string;

  @ApiPropertyOptional({description: 'GST UQC code, e.g. KGS'})
  @IsOptional()
  @IsString()
  @MaxLength(3)
  item_unit_uqc_code?: string;

  @ApiPropertyOptional({enum: ['count', 'weight', 'volume', 'length', 'area']})
  @IsOptional()
  @IsIn(['count', 'weight', 'volume', 'length', 'area'])
  item_unit_quantity_type?: string;

  @ApiPropertyOptional({description: 'Allowed decimals in quantities (0-3)'})
  @IsOptional()
  @IsInt()
  @Min(0)
  item_unit_decimals?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemUnitDto extends PartialType(CreateItemUnitDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
