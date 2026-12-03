import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export const APPROVAL_DOCUMENT_TYPES = ['purchase_order', 'purchase_invoice', 'purchase_requisition'] as const;
export type ApprovalDocumentType = (typeof APPROVAL_DOCUMENT_TYPES)[number];

export class CreateApprovalRuleDto {
  @ApiProperty({ enum: APPROVAL_DOCUMENT_TYPES }) @IsIn(APPROVAL_DOCUMENT_TYPES) document_type!: ApprovalDocumentType;
  @ApiProperty({ example: '50000.00', description: 'Documents with net amount at or above this need approval' }) @IsNumberString() min_amount!: string;
  @ApiPropertyOptional({ example: 'purchasemgmt.approval.manage' }) @IsOptional() @IsString() @MaxLength(80) approver_permission?: string;
}

export class UpdateApprovalRuleDto extends PartialType(CreateApprovalRuleDto) {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_active?: boolean;
}

export class RequestApprovalDto {
  @ApiProperty({ enum: APPROVAL_DOCUMENT_TYPES }) @IsIn(APPROVAL_DOCUMENT_TYPES) document_type!: ApprovalDocumentType;
  @ApiProperty({ format: 'uuid' }) @IsUUID() document_id!: string;
}

export class DecideApprovalDto {
  @ApiProperty({ example: 'Approved within budget' }) @IsString() @IsNotEmpty() @MaxLength(500) decision_remarks!: string;
}

export class ApprovalQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected', 'cancelled'] }) @IsOptional() @IsIn(['pending', 'approved', 'rejected', 'cancelled']) status?: string;
  @ApiPropertyOptional({ enum: APPROVAL_DOCUMENT_TYPES }) @IsOptional() @IsIn(APPROVAL_DOCUMENT_TYPES) document_type?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() document_id?: string;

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
