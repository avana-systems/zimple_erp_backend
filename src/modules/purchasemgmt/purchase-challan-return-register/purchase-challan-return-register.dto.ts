import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLotLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseChallanReturnRegisterLineDto extends PurchaseLotLineBaseDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Source receipt note line being returned (copies its lot)' })
  @IsOptional()
  @IsUUID()
  purchase_challan_register_details_id?: string;
}

/** Create or replace a receipt note return (saved as draft unless post: true). */
export class SavePurchaseChallanReturnRegisterDto extends PurchaseDocumentBaseDto {
  @ApiPropertyOptional({ description: "Supplier return note no; empty = GRR/<FY>/00001" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_challan_return_no?: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_challan_return_date!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Challan being billed (posted, same supplier)' })
  @IsOptional()
  @IsUUID()
  purchase_challan_register_id?: string;

  @ApiProperty({ type: [PurchaseChallanReturnRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseChallanReturnRegisterLineDto)
  lines!: PurchaseChallanReturnRegisterLineDto[];
}
