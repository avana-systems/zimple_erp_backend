import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class BomComponentDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() component_item_master_id!: string;
  @ApiProperty({ example: '0.250', description: 'Per output_qty of the finished item' }) @IsNumberString() component_qty!: string;
  @ApiPropertyOptional({ example: '2' }) @IsOptional() @IsNumberString() wastage_pct?: string;
}

/** Bill of materials of a finished item. */
export class SaveBomDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() finished_item_master_id!: string;
  @ApiProperty({ example: 'Masala mix 1kg batch' }) @IsString() @IsNotEmpty() @MaxLength(120) bom_name!: string;
  @ApiPropertyOptional({ example: '1' }) @IsOptional() @IsNumberString() output_qty?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;

  @ApiProperty({ type: [BomComponentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => BomComponentDto)
  components!: BomComponentDto[];
}

export class ProductionComponentDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Lot to consume; omitted = earliest expiry / oldest first' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiProperty({ example: '2.5' }) @IsNumberString() item_qty!: string;
}

/** Production voucher (SRD 5.24). Components come from the BOM (scaled) unless listed. */
export class SaveProductionVoucherDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) voucher_date?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_bom_id?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Required without a BOM' }) @IsOptional() @IsUUID() finished_item_master_id?: string;
  @ApiProperty({ example: '10' }) @IsNumberString() produced_qty!: string;
  @ApiPropertyOptional({ example: '250.00' }) @IsOptional() @IsNumberString() item_mrp?: string;
  @ApiPropertyOptional({ example: '230.00' }) @IsOptional() @IsNumberString() item_sale_rate?: string;
  @ApiPropertyOptional({ example: 'MM-1203' }) @IsOptional() @IsString() @MaxLength(40) batch_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) mfg_date?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString({ strict: true }) expiry_date?: string;
  @ApiPropertyOptional({ example: '150.00', description: 'Labour / overheads added to the cost' }) @IsOptional() @IsNumberString() extra_cost?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() post?: boolean;

  @ApiPropertyOptional({ type: [ProductionComponentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ProductionComponentDto)
  components?: ProductionComponentDto[];
}

export class ProductionQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() finished_item_master_id?: string;
  @ApiPropertyOptional({ enum: ['draft', 'posted', 'cancelled'] }) @IsOptional() @IsIn(['draft', 'posted', 'cancelled']) status?: string;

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
