import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CloseDayDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  business_date!: string;

  @ApiPropertyOptional({ example: '18450.00', description: 'Cash counted for the whole location' })
  @IsOptional()
  @IsNumberString()
  cash_counted?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class ReopenDayDto {
  @ApiProperty({ example: 'Late bill to be entered' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  reason!: string;
}

export class DayEndReportQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  business_date!: string;
}

export class DayEndQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;
  @ApiPropertyOptional({ enum: ['closed', 'reopened'] }) @IsOptional() @IsIn(['closed', 'reopened']) status?: string;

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

/** Z-report of a closed shift is served from its archive; live = true recomputes it and flags drift from the archive. */
export class ZReportQueryDto {
  @ApiPropertyOptional({ description: 'Recompute instead of serving the archived Z-report', default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  live?: boolean;
}
