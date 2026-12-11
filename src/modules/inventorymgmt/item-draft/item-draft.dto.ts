import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SaveItemDraftDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Item being edited; leave out for a new item' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;

  @ApiPropertyOptional({ example: 'Fortune Sunlite 1L (HSN pending)', description: 'Label in the drafts list; defaults to payload.item_name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The form as typed, stored without validation (same field names as POST /item-masters)',
    example: { item_name: 'Fortune Sunlite Refined Sunflower Oil 1L', item_tracking_type: 'simple', item_hsn: '1512' },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateItemDraftDto {
  @ApiPropertyOptional({ example: 'Fortune Sunlite 1L (HSN pending)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Replaces the stored form' })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class ItemDraftQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only drafts editing this item' })
  @IsOptional()
  @IsUUID()
  item_master_id?: string;
}
