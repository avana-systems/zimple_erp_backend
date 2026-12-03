import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLotLineBaseDto } from '../purchase-document/purchase-document.dto';

export class PurchaseInvoiceRegisterLineDto extends PurchaseLotLineBaseDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Source challan line (copies its lot when the challan moved stock)' })
  @IsOptional()
  @IsUUID()
  purchase_challan_register_details_id?: string;
}

/** Create or replace a purchase invoice (saved as draft unless post: true). */
export class SavePurchaseInvoiceRegisterDto extends PurchaseDocumentBaseDto {
  @ApiProperty({ example: 'INV/4471', description: "Supplier's bill number (required, unique per supplier and FY)" })
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  purchase_invoice_no!: string;

  @ApiProperty({ example: '2026-12-03' })
  @IsDateString({ strict: true })
  purchase_invoice_date!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Purchase order being received / billed (posted, same supplier)' })
  @IsOptional()
  @IsUUID()
  purchase_order_register_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Challan being billed (posted, same supplier)' })
  @IsOptional()
  @IsUUID()
  purchase_challan_register_id?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Defaults to bill date + supplier credit days' })
  @IsOptional()
  @IsDateString({ strict: true })
  due_date?: string;

  @ApiProperty({ type: [PurchaseInvoiceRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseInvoiceRegisterLineDto)
  lines!: PurchaseInvoiceRegisterLineDto[];
}
