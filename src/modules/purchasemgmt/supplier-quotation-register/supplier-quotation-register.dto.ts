import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class SupplierQuotationLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ example: '48' }) @IsNumberString() quoted_qty!: string;
  @ApiProperty({ example: '71.00' }) @IsNumberString() rate!: string;
  @ApiPropertyOptional({ example: '2' }) @IsOptional() @IsNumberString() discount_pct?: string;
  @ApiPropertyOptional({ example: '5' }) @IsOptional() @IsNumberString() gst_rate?: string;
  @ApiPropertyOptional({ example: '100' }) @IsOptional() @IsNumberString() mrp?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() purchase_requisition_register_details_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) remarks?: string;
}

/** A supplier's quotation (SRD 4.14). */
export class CreateSupplierQuotationDto {
  @ApiProperty({ format: 'uuid', description: 'Supplier' }) @IsUUID() account_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: 'Q-2291' }) @IsOptional() @IsString() @MaxLength(30) quotation_no?: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) quotation_date?: string;
  @ApiPropertyOptional({ example: '2026-12-15' }) @IsOptional() @IsDateString({ strict: true }) valid_until?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() purchase_requisition_register_id?: string;
  @ApiPropertyOptional({ example: 3 }) @IsOptional() @IsInt() @Min(0) delivery_days?: number;
  @ApiPropertyOptional({ example: '30 days credit' }) @IsOptional() @IsString() @MaxLength(200) payment_terms?: string;
  @ApiPropertyOptional({ example: '150.00' }) @IsOptional() @IsNumberString() freight?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) remarks?: string;

  @ApiProperty({ type: [SupplierQuotationLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SupplierQuotationLineDto)
  lines!: SupplierQuotationLineDto[];
}

export class SelectQuotationDto {
  @ApiPropertyOptional({ type: [String], description: 'Lines to order (default all)' }) @IsOptional() @IsArray() @IsUUID('all', { each: true }) line_ids?: string[];
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) purchase_order_date?: string;
}

export class CompareQuotationsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() purchase_requisition_register_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
}

export class SupplierQuotationQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() account_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() purchase_requisition_register_id?: string;
  @ApiPropertyOptional({ enum: ['received', 'selected', 'rejected', 'cancelled'] }) @IsOptional() @IsIn(['received', 'selected', 'rejected', 'cancelled']) status?: string;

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
