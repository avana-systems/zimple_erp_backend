import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsNumberString, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class TransferLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Lot to send; omitted = earliest expiry / oldest first at dispatch' }) @IsOptional() @IsUUID() item_child_barcode_id?: string;
  @ApiProperty({ example: '12' }) @IsNumberString() item_qty!: string;
}

/** Stock transfer between locations (SRD 5.19). */
export class SaveStockTransferDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() from_location_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() to_location_master_id!: string;
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) transfer_date?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) remarks?: string;

  @ApiProperty({ type: [TransferLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => TransferLineDto)
  lines!: TransferLineDto[];
}

export class DispatchTransferDto {
  @ApiPropertyOptional({ description: 'Serial numbers per line_no for serial-tracked items', example: { '1': ['SN001', 'SN002'] } })
  @IsOptional()
  @IsObject()
  serials?: Record<string, string[]>;
}

export class ReceivedLineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() line_id!: string;
  @ApiProperty({ example: '11' }) @IsNumberString() received_qty!: string;
}

/** Stock transfer receipt (SRD 5.21); lines left out are received in full. */
export class ReceiveTransferDto {
  @ApiPropertyOptional({ example: '2026-12-04' }) @IsOptional() @IsDateString({ strict: true }) received_date?: string;
  @ApiPropertyOptional({ type: [ReceivedLineDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => ReceivedLineDto) lines?: ReceivedLineDto[];
  @ApiPropertyOptional({ example: '1 carton damaged in transit' }) @IsOptional() @IsString() @MaxLength(1000) receipt_remarks?: string;
}

export class StockTransferQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() from_location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() to_location_master_id?: string;
  @ApiPropertyOptional({ enum: ['draft', 'dispatched', 'received', 'cancelled'] }) @IsOptional() @IsIn(['draft', 'dispatched', 'received', 'cancelled']) status?: string;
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
