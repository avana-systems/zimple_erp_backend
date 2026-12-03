import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumberString, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Min / reorder / max quantity of an item at a location (upsert by item + location). */
export class UpsertReorderLevelDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiProperty({ example: '20', description: 'Reorder when available falls to this' }) @IsNumberString() min_qty!: string;
  @ApiProperty({ example: '48', description: 'Usual order quantity' }) @IsNumberString() reorder_qty!: string;
  @ApiPropertyOptional({ example: '120', description: 'Order up to this level' }) @IsOptional() @IsNumberString() max_qty?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() preferred_supplier_id?: string;
  @ApiPropertyOptional({ example: 3 }) @IsOptional() @IsInt() @Min(0) @Max(365) lead_time_days?: number;
}

export class ReorderLevelQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
}
