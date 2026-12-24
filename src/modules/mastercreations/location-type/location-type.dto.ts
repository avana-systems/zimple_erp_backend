import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** "Create New Location Type" panel of the Branch Creation & Edit screen. */
export class CreateLocationTypeDto {
  @ApiProperty({ example: 'Dark Store', description: 'e.g. Warehouse/Godown, SalePoint, Store, Office, Manufacturing Facility; unique in the business' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  location_type_name!: string;

  @ApiProperty({ example: 'Online order fulfilment only', description: 'Operational purpose of this location type' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  purpose!: string;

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

  @ApiPropertyOptional({ example: 0, description: 'Max employees at one location of this type; 0 or omitted = no limit' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  employee_limit?: number;

  @ApiPropertyOptional({ default: true, description: '"Active Status: Is Active"' })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}

export class UpdateLocationTypeDto extends PartialType(CreateLocationTypeDto) {}
