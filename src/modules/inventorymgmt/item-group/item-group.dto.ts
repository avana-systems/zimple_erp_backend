import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemGroupDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  item_group_name!: string;

  @ApiProperty({description: 'item_category id'})
  @IsUUID()
  item_category_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemGroupDto extends PartialType(CreateItemGroupDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
