import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export const SERIAL_STATUSES = ['in_stock', 'sold', 'returned_to_supplier', 'in_transit', 'consumed', 'written_off', 'quarantined', 'reversed'] as const;

export class SerialQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ enum: SERIAL_STATUSES }) @IsOptional() @IsIn(SERIAL_STATUSES) status?: string;
  @ApiPropertyOptional({ description: 'Serial number contains' }) @IsOptional() @IsString() @MaxLength(80) search?: string;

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

export class SerialLookupDto {
  @ApiProperty({ example: 'IMEI356938035643809' }) @IsString() @MaxLength(80) serial_no!: string;
}
