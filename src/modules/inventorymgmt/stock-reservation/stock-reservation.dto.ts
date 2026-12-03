import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Manual reservation (sales orders reserve automatically when posted). */
export class CreateReservationDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiProperty({ example: '5' }) @IsNumberString() reserved_qty!: string;
  @ApiPropertyOptional({ example: '2026-12-10T18:00:00+05:30' }) @IsOptional() @IsDateString() expires_at?: string;
}

export class ReservationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() source_doc_id?: string;
  @ApiPropertyOptional({ enum: ['active', 'fulfilled', 'released', 'expired'] }) @IsOptional() @IsIn(['active', 'fulfilled', 'released', 'expired']) status?: string;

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

export class AvailabilityQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
}
