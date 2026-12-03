import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class PaymentAllocationDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() purchase_invoice_register_id!: string;
  @ApiProperty({ example: '1786.00' }) @IsNumberString() amount!: string;
}

/** Payment to a supplier, settled against invoices. */
export class CreateSupplierPaymentDto {
  @ApiProperty({ format: 'uuid', description: 'Supplier' }) @IsUUID() account_master_id!: string;
  @ApiProperty({ format: 'uuid', description: 'Paying location (sets the financial year)' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-10' }) @IsOptional() @IsDateString({ strict: true }) payment_date?: string;
  @ApiProperty({ example: '1786.00' }) @IsNumberString() amount!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() mode_of_payment_id?: string;
  @ApiPropertyOptional({ example: 'NEFT-77120' }) @IsOptional() @IsString() @MaxLength(50) reference_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) remarks?: string;

  @ApiPropertyOptional({ type: [PaymentAllocationDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PaymentAllocationDto)
  allocations?: PaymentAllocationDto[];

  @ApiPropertyOptional({ default: false, description: 'Settle the oldest due invoices first (when no allocations are sent)' }) @IsOptional() @IsBoolean() auto_allocate?: boolean;
}

export class SupplierPaymentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() account_master_id?: string;
  @ApiPropertyOptional({ enum: ['posted', 'cancelled'] }) @IsOptional() @IsIn(['posted', 'cancelled']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) to?: string;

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

export class OutstandingQueryDto {
  @ApiProperty({ format: 'uuid', description: 'Supplier' }) @IsUUID() account_master_id!: string;
}
