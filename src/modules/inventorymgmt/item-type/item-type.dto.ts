import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemTypeDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  item_type_name!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(10)
  item_type_symbol?: string;

  @ApiPropertyOptional({description: 'false for services'})
  @IsOptional()
  @IsBoolean()
  is_stock_tracked?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemTypeDto extends PartialType(CreateItemTypeDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
