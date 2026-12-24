import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class SaveLocationDraftDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Branch being edited; leave out for a new branch' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ example: 'Pune Factory (GSTIN pending)', description: 'Label in the drafts list; defaults to payload.location_name' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The form as typed, stored without validation (same field names as POST /location-masters)',
    example: { location_name: 'Pune Factory', location_type_id: 't5…', pin: '411019' },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateLocationDraftDto {
  @ApiPropertyOptional({ example: 'Pune Factory (GSTIN pending)' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Replaces the stored form' })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class LocationDraftQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only drafts editing this branch' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;
}
