import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class CommissionQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() sales_agent_master_id?: string;
  @ApiPropertyOptional({ enum: ['accrued', 'paid', 'cancelled'] }) @IsOptional() @IsIn(['accrued', 'paid', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;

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

export class PayCommissionDto {
  @ApiProperty({ type: [String], description: 'Accrued commission rows to mark paid' })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('all', { each: true })
  ids!: string[];

  @ApiPropertyOptional({ example: 'NEFT-0091' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  paid_reference?: string;
}
