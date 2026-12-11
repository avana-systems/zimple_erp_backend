import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SaveCustomerDraftDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Customer being edited; leave out for a new customer' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ example: 'Apex Logistics (GSTIN pending)', description: 'Label in the drafts list; defaults to payload.customer_name' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The form as typed, stored without validation (same field names as POST /customer-masters)',
    example: { customer_type: 'b2b_wholesale', customer_name: 'Apex Logistics & Mart', customer_phone: '+91 99100 88221' },
  })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class UpdateCustomerDraftDto {
  @ApiPropertyOptional({ example: 'Apex Logistics (GSTIN pending)' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(120)
  draft_title?: string;

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'Replaces the stored form' })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class CustomerDraftQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only drafts editing this customer' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;
}
