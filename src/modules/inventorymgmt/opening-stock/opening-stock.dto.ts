import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** One lot of opening stock. */
export class OpeningStockLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  item_master_id!: string;

  @ApiProperty({ example: '24', description: 'Positive quantity' })
  @IsNumberString()
  item_qty!: string;

  @ApiProperty({ example: '72.50', description: 'Unit cost' })
  @IsNumberString()
  item_pur_rate!: string;

  @ApiPropertyOptional({ example: '100.00' })
  @IsOptional()
  @IsNumberString()
  item_mrp?: string;

  @ApiPropertyOptional({ example: '95.00' })
  @IsOptional()
  @IsNumberString()
  item_sale_rate?: string;

  @ApiPropertyOptional({ example: 'B2611' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  batch_no?: string;

  @ApiPropertyOptional({ example: '2027-06-30' })
  @IsOptional()
  @IsDateString({ strict: true })
  expiry_date?: string;

  @ApiPropertyOptional({ type: [String], description: 'Serial numbers (serial-tracked items; requires post: true)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  serial_numbers?: string[];
}

/** Bulk opening-stock entry for one location. */
export class CreateOpeningStockDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Defaults to the financial year containing today' })
  @IsOptional()
  @IsUUID()
  financial_year_id?: string;

  @ApiPropertyOptional({ default: false, description: 'Post into stock immediately instead of saving drafts' })
  @IsOptional()
  @IsBoolean()
  post?: boolean;

  @ApiProperty({ type: [OpeningStockLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => OpeningStockLineDto)
  lines!: OpeningStockLineDto[];
}

export class UpdateOpeningStockDto extends PartialType(OpeningStockLineDto) {}

export class PostOpeningStockBatchDto {
  @ApiProperty({ type: [String], description: 'Draft ids to post' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids!: string[];
}

export class OpeningStockQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  financial_year_id?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ enum: ['draft', 'posted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'posted', 'cancelled'])
  status?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  pageSize: number = 100;
}

