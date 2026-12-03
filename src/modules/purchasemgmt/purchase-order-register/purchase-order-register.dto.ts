import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseOrderRegisterLineDto extends PurchaseLineBaseDto {}

/** Create or replace a purchase order (saved as draft unless post: true). */
export class SavePurchaseOrderRegisterDto extends PurchaseDocumentBaseDto {
  @ApiPropertyOptional({ description: "Leave empty to auto-number (PO/<FY>/00001)" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_order_no?: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_order_date!: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Expected delivery date' })
  @IsOptional()
  @IsDateString({ strict: true })
  expected_date?: string;

  @ApiProperty({ type: [PurchaseOrderRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderRegisterLineDto)
  lines!: PurchaseOrderRegisterLineDto[];
}
