import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemCategoryDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  item_category_name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemCategoryDto extends PartialType(CreateItemCategoryDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
