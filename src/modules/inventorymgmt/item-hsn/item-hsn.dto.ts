import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateItemHsnDto {
  @ApiProperty({ example: '19053100' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  @Matches(/^\d{4}(\d{2}){0,2}$/, { message: 'item_hsn must be 4, 6 or 8 digits' })
  item_hsn!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(500)
  item_hsn_desc?: string;

  @ApiPropertyOptional({enum: ['goods', 'service']})
  @IsOptional()
  @IsIn(['goods', 'service'])
  item_hsn_type?: string;

  @ApiPropertyOptional({description: 'Default GST slab for items with this HSN'})
  @IsOptional()
  @IsUUID()
  item_tax_master_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateItemHsnDto extends PartialType(CreateItemHsnDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
