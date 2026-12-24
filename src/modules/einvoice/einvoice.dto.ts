import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { EINVOICE_DOC_TYPES, IRN_CANCEL_REASONS, IrnCancelReason } from './einvoice.interface';

export class CancelIrnDto {
  @ApiProperty({ enum: Object.keys(IRN_CANCEL_REASONS), example: 'data_entry_mistake' })
  @IsIn(Object.keys(IRN_CANCEL_REASONS))
  reason!: IrnCancelReason;

  @ApiProperty({ example: 'Wrong buyer GSTIN', description: 'Sent to the IRP (max 100 characters)' })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  remark!: string;
}

export class EinvoiceCredentialsDto {
  @ApiProperty({ example: 'API_ACME_27', description: 'API user created on the e-invoice portal for this GSTIN' })
  @IsString()
  @MinLength(3)
  @MaxLength(60)
  username!: string;

  @ApiProperty({ format: 'password' })
  @IsString()
  @MinLength(4)
  @MaxLength(100)
  password!: string;
}

export class EinvoicePendingQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @IsDateString({ strict: true }) from?: string;
  @ApiPropertyOptional({ example: '2026-12-31' }) @IsOptional() @IsDateString({ strict: true }) to?: string;
  @ApiPropertyOptional({ enum: ['pending', 'failed'] }) @IsOptional() @IsIn(['pending', 'failed']) status?: string;
}

export class EinvoiceLogQueryDto {
  @ApiPropertyOptional({ enum: EINVOICE_DOC_TYPES }) @IsOptional() @IsIn(EINVOICE_DOC_TYPES) doc_type?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() doc_id?: string;

  @ApiPropertyOptional({ default: false, description: 'Include the JSON sent and the IRP response' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  include_payload?: boolean;

  @ApiPropertyOptional({ default: 50 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}
