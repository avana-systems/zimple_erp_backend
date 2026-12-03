import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLotLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseChallanRegisterLineDto extends PurchaseLotLineBaseDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Source purchase order line' })
  @IsOptional()
  @IsUUID()
  purchase_order_register_details_id?: string;
}

/** Create or replace a purchase challan (saved as draft unless post: true). */
export class SavePurchaseChallanRegisterDto extends PurchaseDocumentBaseDto {
  @ApiPropertyOptional({ description: "Supplier's delivery challan no; empty = GRN/<FY>/00001" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_challan_no?: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_challan_date!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Purchase order being received / billed (posted, same supplier)' })
  @IsOptional()
  @IsUUID()
  purchase_order_register_id?: string;

  @ApiProperty({ type: [PurchaseChallanRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseChallanRegisterLineDto)
  lines!: PurchaseChallanRegisterLineDto[];
}
