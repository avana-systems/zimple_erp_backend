import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

/** "Indian Currency Denomination Counter": notes and coins in circulation (₹2,000 notes are still legal tender). */
export const NOTE_VALUES = [2000, 500, 200, 100, 50, 20, 10] as const;
export const COIN_VALUES = [20, 10, 5, 2, 1] as const;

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

/** One row of the denomination counter: "₹500 × 38". */
export class DenominationLineDto {
  @ApiProperty({ enum: ['note', 'coin'] })
  @IsIn(['note', 'coin'])
  kind!: 'note' | 'coin';

  @ApiProperty({ example: 500, description: `Notes: ${NOTE_VALUES.join(', ')}; coins: ${COIN_VALUES.join(', ')}` })
  @Type(() => Number)
  @IsInt()
  @IsIn([...new Set([...NOTE_VALUES, ...COIN_VALUES])])
  value!: number;

  @ApiProperty({ example: 38 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  count!: number;
}

/**
 * Close the shift. Cash: give the denomination count (+ loose cash) or counted_cash (both = must agree).
 * Non-cash tenders (UPI / card / bank) may be declared in the same call. Safe drop + retained float split the counted
 * cash; give one and the other is the rest.
 */
export class CloseShiftDto {
  @ApiPropertyOptional({ example: '34900.00', description: 'Cash counted in the drawer; computed from denominations when omitted' })
  @IsOptional()
  @IsNumberString()
  counted_cash?: string;

  @ApiPropertyOptional({ type: [DenominationLineDto], description: 'Notes and coins counted (rows with count 0 may be left out)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => DenominationLineDto)
  denominations?: DenominationLineDto[];

  @ApiPropertyOptional({ example: '0.00', description: 'CUSTOM / LOOSE CASH ENTRY: bundled cash, petty-cash vouchers, lump sums' })
  @IsOptional()
  @IsNumberString()
  loose_cash?: string;

  @ApiPropertyOptional({ type: [TenderLineDto], description: 'Non-Cash Tenders: settlement amounts per UPI / card / bank mode (cash is counted above)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => TenderLineDto)
  tenders?: TenderLineDto[];

  @ApiPropertyOptional({ example: '29900.00', description: 'Cash handed over to the main safe' })
  @IsOptional()
  @IsNumberString()
  safe_drop_amount?: string;

  @ApiPropertyOptional({ example: '5000.00', description: 'Cash retained in the drawer as the next opening float' })
  @IsOptional()
  @IsNumberString()
  retained_float?: string;

  @ApiPropertyOptional({ example: 'Cash handed over to Main Safe. ₹5,000 retained as next day opening float.', description: 'CLOSING REMARKS / SAFE DROP NOTE' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  closing_notes?: string;
}

/** "Submit Cash & Close Day (F10)": closes the shift and, when it was the last open one at the location, the business day. */
export class SubmitShiftCloseDto extends CloseShiftDto {
  @ApiPropertyOptional({ default: true, description: 'false = close the shift only' })
  @IsOptional()
  @IsBoolean()
  close_day?: boolean;
}

export class OpeningFloatQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() counter_master_id!: string;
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
