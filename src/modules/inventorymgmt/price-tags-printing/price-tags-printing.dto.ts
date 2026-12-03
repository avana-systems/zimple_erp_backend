import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsNumberString, IsOptional, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class PriceTagLineDto {
  @ApiProperty({ format: 'uuid', description: 'Lot whose child barcode is printed' })
  @IsUUID()
  item_child_barcode_id!: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  copies?: number;

  @ApiPropertyOptional({ example: '10', description: 'Label discount % on the sale rate' })
  @IsOptional()
  @IsNumberString()
  item_discount_percent?: string;
}

export class PrintPriceTagsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ type: [PriceTagLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PriceTagLineDto)
  lines!: PriceTagLineDto[];
}

export class PriceTagsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}
