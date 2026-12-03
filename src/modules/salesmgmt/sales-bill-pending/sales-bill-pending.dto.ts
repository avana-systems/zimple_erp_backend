import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNumberString, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';

export class HeldLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) item_barcode?: string;
  @ApiProperty({ example: '2' }) @IsNumberString() item_qty!: string;
  @ApiPropertyOptional({ example: '95.00' }) @IsOptional() @IsNumberString() item_sale_rate?: string;
  @ApiPropertyOptional({ example: '0' }) @IsOptional() @IsNumberString() item_discount_pct?: string;
}

/** Park the current POS cart (SRD: Held Bills / Pending Bills). */
export class HoldBillDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() counter_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() customer_master_id?: string;
  @ApiPropertyOptional({ example: 'Table 4 / Mr. Rao' }) @IsOptional() @IsString() @MaxLength(80) pending_bill_name?: string;

  @ApiProperty({ type: [HeldLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => HeldLineDto)
  lines!: HeldLineDto[];
}

export class HeldBillQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() counter_master_id?: string;
}
