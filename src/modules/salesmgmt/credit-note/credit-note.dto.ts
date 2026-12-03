import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/** Manual credit note / sales adjustment (SRD 3.22). */
export class CreateCreditNoteDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Omit for a bearer note anyone can redeem' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiProperty({ example: '150.00' })
  @IsNumberString()
  amount!: string;

  @ApiProperty({ example: 'Price difference on bill INV/2026-27/00012' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ enum: ['manual', 'adjustment'], default: 'manual' })
  @IsOptional()
  @IsIn(['manual', 'adjustment'])
  source_doc_type?: 'manual' | 'adjustment';

  @ApiPropertyOptional({ example: '2026-12-03' })
  @IsOptional()
  @IsDateString({ strict: true })
  credit_note_date?: string;
}

export class CreditNoteQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() customer_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ enum: ['open', 'redeemed', 'cancelled', 'expired'] }) @IsOptional() @IsIn(['open', 'redeemed', 'cancelled', 'expired']) status?: string;
  @ApiPropertyOptional({ enum: ['sales_return', 'manual', 'adjustment'] }) @IsOptional() @IsIn(['sales_return', 'manual', 'adjustment']) source_doc_type?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) search?: string;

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
