import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class OpenShiftDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  counter_master_id!: string;

  @ApiProperty({ example: '2000.00', description: 'Cash float in the drawer at opening' })
  @IsNumberString()
  opening_float!: string;

  @ApiPropertyOptional({ example: '2026-12-03', description: 'Defaults to today (IST)' })
  @IsOptional()
  @IsDateString({ strict: true })
  business_date?: string;
}

export class CashMovementDto {
  @ApiProperty({ enum: ['cash_in', 'cash_out', 'drawer_open'] })
  @IsIn(['cash_in', 'cash_out', 'drawer_open'])
  movement_type!: 'cash_in' | 'cash_out' | 'drawer_open';

  @ApiPropertyOptional({ example: '500.00', description: 'Not needed for drawer_open (no sale)' })
  @IsOptional()
  @IsNumberString()
  amount?: string;

  @ApiProperty({ example: 'Change from bank' })
  @IsString()
  @MaxLength(300)
  reason!: string;
}

export class TenderLineDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  mode_of_payment_id!: string;

  @ApiProperty({ example: '15400.00', description: 'Amount counted / per settlement report' })
  @IsNumberString()
  declared_amount!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  remarks?: string;
}

/** Tender declaration (SRD 3.17). */
export class DeclareTenderDto {
  @ApiProperty({ type: [TenderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  tenders!: TenderLineDto[];
}

export class CloseShiftDto {
  @ApiProperty({ example: '17350.00', description: 'Cash counted in the drawer' })
  @IsNumberString()
  counted_cash!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  closing_notes?: string;
}

export class ShiftQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() counter_master_id?: string;
  @ApiPropertyOptional({ enum: ['open', 'closed'] }) @IsOptional() @IsIn(['open', 'closed']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) business_date?: string;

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
