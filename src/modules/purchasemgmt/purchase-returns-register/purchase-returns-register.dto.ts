import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLotLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseReturnsRegisterLineDto extends PurchaseLotLineBaseDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Source invoice line being returned (copies its lot)' })
  @IsOptional()
  @IsUUID()
  purchase_invoice_register_details_id?: string;
}

/** Create or replace a purchase return (saved as draft unless post: true). */
export class SavePurchaseReturnsRegisterDto extends PurchaseDocumentBaseDto {
  @ApiPropertyOptional({ description: "Debit note no; empty = PR/<FY>/00001" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_returns_no?: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_returns_date!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Invoice being returned against (posted, same supplier)' })
  @IsOptional()
  @IsUUID()
  purchase_invoice_register_id?: string;

  @ApiProperty({ type: [PurchaseReturnsRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseReturnsRegisterLineDto)
  lines!: PurchaseReturnsRegisterLineDto[];
}
