import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsNumberString, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';

export class StatementQueryDto {
  @ApiProperty({ example: '2026-04-01' }) @IsDateString({ strict: true }) from!: string;
  @ApiProperty({ example: '2027-03-31' }) @IsDateString({ strict: true }) to!: string;
}

/** One entry as printed on the supplier's statement (their books: debit = we paid / returned, credit = they billed). */
export class SupplierStatementLineDto {
  @ApiPropertyOptional({ example: '2026-12-05' }) @IsOptional() @IsDateString({ strict: true }) entry_date?: string;
  @ApiPropertyOptional({ example: 'INV-1001' }) @IsOptional() @IsString() @MaxLength(50) document_no?: string;
  @ApiPropertyOptional({ example: '0' }) @IsOptional() @IsNumberString() debit?: string;
  @ApiPropertyOptional({ example: '1786.00' }) @IsOptional() @IsNumberString() credit?: string;
}

export class ReconcileStatementDto {
  @ApiProperty({ example: '2026-12-01' }) @IsDateString({ strict: true }) period_from!: string;
  @ApiProperty({ example: '2026-12-31' }) @IsDateString({ strict: true }) period_to!: string;
  @ApiProperty({ example: '1786.00', description: "Closing balance on the supplier's statement (amount we owe)" }) @IsNumberString() supplier_closing_balance!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) remarks?: string;

  @ApiProperty({ type: [SupplierStatementLineDto] })
  @IsArray()
  @ArrayMaxSize(2000)
  @ValidateNested({ each: true })
  @Type(() => SupplierStatementLineDto)
  lines!: SupplierStatementLineDto[];
}

export class ReconciliationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() account_master_id?: string;
}
