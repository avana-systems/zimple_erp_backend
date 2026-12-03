import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsDateString, IsNumberString, IsOptional, IsUUID, ValidateNested } from 'class-validator';

export class ReorderSuggestionQueryDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Only items of this preferred / last supplier' }) @IsOptional() @IsUUID() account_master_id?: string;
}

export class ReorderPickDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ example: '48', description: 'Defaults to the suggested quantity' }) @IsOptional() @IsNumberString() qty?: string;
  @ApiPropertyOptional({ format: 'uuid', description: 'Defaults to the preferred / last supplier' }) @IsOptional() @IsUUID() account_master_id?: string;
}

export class CreateReorderPurchaseOrdersDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiPropertyOptional({ type: [ReorderPickDto], description: 'Defaults to every suggestion' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderPickDto)
  items?: ReorderPickDto[];
  @ApiPropertyOptional({ example: '2026-12-03' }) @IsOptional() @IsDateString({ strict: true }) purchase_order_date?: string;
}
