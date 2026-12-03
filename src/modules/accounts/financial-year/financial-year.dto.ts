import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsUUID } from 'class-validator';
import { FinancialPeriodStatus } from './financial-year.interface';

export class CreateFinancialYearDto {
  @ApiProperty({ format: 'uuid', description: 'legal_entity_master whose books this year belongs to' })
  @IsUUID()
  legal_entity_master_id!: string;

  @ApiPropertyOptional({ example: '2026-04-01', description: 'First day of a month; default = 1 April of the current Indian FY' })
  @IsOptional()
  @IsDateString({ strict: true })
  start_date?: string;

  @ApiPropertyOptional({
    example: '2026-12-01',
    description: 'Opening configuration: first date with entries (opening balances are as of the day before). Default = start_date',
  })
  @IsOptional()
  @IsDateString({ strict: true })
  books_begin_date?: string;
}

export class SetPeriodStatusDto {
  @ApiProperty({ enum: FinancialPeriodStatus, description: 'open → soft_closed → locked; only the owner can reopen a locked period' })
  @IsIn(Object.values(FinancialPeriodStatus))
  status!: FinancialPeriodStatus;
}
