import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemIngredientsMasterDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  ingredient_name!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(500)
  ingredient_description?: string;

  @ApiPropertyOptional({description: 'Non-vegetarian marker'})
  @IsOptional()
  @IsBoolean()
  ingredient_is_red_dot?: boolean;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsBoolean()
  ingredient_is_allergen?: boolean;

  @ApiPropertyOptional({enum: ['none', 'low', 'medium', 'high']})
  @IsOptional()
  @IsIn(['none', 'low', 'medium', 'high'])
  ingredient_health_hazard_level?: string;
}

export class UpdateItemIngredientsMasterDto extends PartialType(CreateItemIngredientsMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
