import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Matches, Max, Min, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Location + as-of date shared by every dashboard call. No location = all locations of the business. */
export class DashboardQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'One location; omit for the whole business ("Main Hub + 3 Depots")' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ example: '2026-12-11', description: 'As-of business date (default: today, IST)' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;
}

export class DashboardListQueryDto extends DashboardQueryDto {
  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;
}

export class DashboardExpiryQueryDto extends DashboardListQueryDto {
  @ApiPropertyOptional({ default: 0, description: 'Window start, days from the as-of date ("Expiring Batches (30-60d)" → 30)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  from_days: number = 0;

  @ApiPropertyOptional({ default: 60, description: 'Window end, days from the as-of date' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  to_days: number = 60;
}

export class DashboardSalesFeedQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;

  @ApiPropertyOptional({ example: '2026-12-11', description: 'Business date (default: today, IST)' })
  @IsOptional()
  @IsDateString({ strict: true })
  date?: string;

  @ApiPropertyOptional({ example: '8471', description: '"Filter by HSN": bills with at least one line under this HSN (prefix match)' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{2,8}$/, { message: 'hsn must be 2–8 digits' })
  hsn?: string;
}

export class SetDailyTargetDto {
  @ApiPropertyOptional({ example: '950000.00', nullable: true, description: 'Daily net sales target in ₹; null clears it' })
  @ValidateIf((_, v) => v !== null)
  @IsNumberString()
  daily_sales_target!: string | null;
}
