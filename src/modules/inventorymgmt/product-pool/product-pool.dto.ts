import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class ProductPoolQueryDto {
  @ApiPropertyOptional({ description: 'Name, brand or barcode' }) @IsOptional() @IsString() @MaxLength(80) search?: string;
  @ApiPropertyOptional({ example: '8901719110016' }) @IsOptional() @IsString() @MaxLength(64) barcode?: string;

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

/** Import pool products as items of this business (SRD 5.11). */
export class ImportFromPoolDto {
  @ApiProperty({ type: [String], description: 'Product pool ids' }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsUUID('all', { each: true }) ids!: string[];
}

/** Share one of our items with the common pool. */
export class ContributeToPoolDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
}
