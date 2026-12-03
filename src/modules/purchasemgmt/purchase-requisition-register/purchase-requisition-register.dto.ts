import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class RequisitionLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ example: '48' }) @IsNumberString() required_qty!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() preferred_supplier_id?: string;
  @ApiPropertyOptional({ example: '72.50', description: 'Defaults to the last purchase rate when converting' }) @IsOptional() @IsNumberString() estimated_rate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) remarks?: string;
}

/** Purchase requisition (SRD 4.13). */
export class SaveRequisitionDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) requisition_date?: string;
  @ApiPropertyOptional({ example: '2026-12-10' }) @IsOptional() @IsDateString({ strict: true }) required_by?: string;
  @ApiPropertyOptional({ enum: ['low', 'normal', 'high', 'urgent'], default: 'normal' }) @IsOptional() @IsIn(['low', 'normal', 'high', 'urgent']) priority?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) remarks?: string;

  @ApiProperty({ type: [RequisitionLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RequisitionLineDto)
  lines!: RequisitionLineDto[];
}

export class ApproveRequisitionDto {
  @ApiPropertyOptional({ description: 'Approved quantity per line id (defaults to required)', example: { '<line id>': '40' } })
  @IsOptional()
  approved_qty?: Record<string, string>;
}

export class RejectRequisitionDto {
  @ApiProperty({ example: 'Stock sufficient' }) @IsString() @IsNotEmpty() @MaxLength(500) rejection_reason!: string;
}

export class ConvertRequisitionDto {
  @ApiPropertyOptional({ format: 'uuid', description: "Supplier for lines without a preferred supplier" }) @IsOptional() @IsUUID() account_master_id?: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) purchase_order_date?: string;
}

export class RequisitionQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ enum: ['draft', 'submitted', 'approved', 'rejected', 'converted', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'submitted', 'approved', 'rejected', 'converted', 'cancelled'])
  status?: string;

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
