import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateLocationTypeDto {
  @ApiProperty({ example: 'Dark Store' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  location_type_name!: string;

  @ApiPropertyOptional({ example: 'Online order fulfilment only' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  purpose?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_sale_permitted?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_purchase_permitted?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_stock_permitted?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  is_production_permitted?: boolean;

  @ApiPropertyOptional({ description: 'Max employees at a location of this type; omit for no limit' })
  @IsOptional()
  @IsInt()
  @Min(1)
  employee_limit?: number;
}

export class UpdateLocationTypeDto extends PartialType(CreateLocationTypeDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
