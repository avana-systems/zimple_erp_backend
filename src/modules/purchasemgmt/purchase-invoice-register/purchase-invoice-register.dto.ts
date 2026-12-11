import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { PurchaseDocumentBaseDto, PurchaseLotLineBaseDto } from '../purchase-document/purchase-document.dto';
import { ITC_STATUSES, ItcStatus, PURCHASE_PAYMENT_MODES, PurchasePaymentMode } from './purchase-invoice-register.interface';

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

  @ApiPropertyOptional({ enum: PURCHASE_PAYMENT_MODES, default: 'credit', description: 'Credit (due after credit days), bank / cheque (paid with the bill: a supplier payment is recorded on posting), advance_adjust (settled from unallocated advances on posting)' })
  @IsOptional()
  @IsIn(PURCHASE_PAYMENT_MODES)
  payment_mode?: PurchasePaymentMode;

  @ApiPropertyOptional({ format: 'uuid', description: 'Mode of payment for bank / cheque bills' })
  @IsOptional()
  @IsUUID()
  mode_of_payment_id?: string;

  @ApiPropertyOptional({ example: 'UTR2612110045', description: 'NEFT UTR / cheque number (required for cheque)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  payment_reference_no?: string;

  @ApiPropertyOptional({ example: '2026-12-11' })
  @IsOptional()
  @IsDateString({ strict: true })
  cheque_date?: string;

  @ApiPropertyOptional({ example: '331009876543', description: 'E-way bill number (12 digits)' })
  @IsOptional()
  @Matches(/^\d{12}$/, { message: 'eway_bill_no must be 12 digits' })
  eway_bill_no?: string;

  @ApiPropertyOptional({ example: '2026-12-10' })
  @IsOptional()
  @IsDateString({ strict: true })
  eway_bill_date?: string;

  @ApiPropertyOptional({ description: "Supplier's e-invoice IRN (64 hex characters)" })
  @IsOptional()
  @Matches(/^[0-9a-fA-F]{64}$/, { message: 'supplier_irn must be 64 hexadecimal characters' })
  supplier_irn?: string;

  @ApiPropertyOptional({ example: '112610123456789' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  supplier_ack_no?: string;

  @ApiPropertyOptional({ example: 'DL01AB1234' })
  @IsOptional()
  @Matches(/^[A-Za-z0-9 -]{4,15}$/, { message: 'vehicle_no must be 4-15 letters / digits' })
  vehicle_no?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  transporter_name?: string;

  @ApiPropertyOptional({ format: 'uuid', description: '"Purchase Entry Counter" the bill is keyed in at (active, same location)' })
  @IsOptional()
  @IsUUID()
  counter_master_id?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Held bill this entry was recalled from; discarded once the invoice is saved' })
  @IsOptional()
  @IsUUID()
  pending_bill_ref?: string;

  @ApiProperty({ type: [PurchaseInvoiceRegisterLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => PurchaseInvoiceRegisterLineDto)
  lines!: PurchaseInvoiceRegisterLineDto[];
}

/** Live settlement for the entry screen: same body as saving, but the supplier's bill number may still be blank. */
export class PreviewPurchaseInvoiceRegisterDto extends OmitType(SavePurchaseInvoiceRegisterDto, ['purchase_invoice_no', 'post', 'pending_bill_ref'] as const) {
  @ApiPropertyOptional({ example: 'INV/4471' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  purchase_invoice_no?: string;
}

export class PreviewPurchaseInvoiceQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Draft being edited (excluded from the duplicate-bill check)' })
  @IsOptional()
  @IsUUID()
  purchase_invoice_register_id?: string;
}

export class ThreeWayMatchQueryDto {
  @ApiPropertyOptional({ example: '2', default: '2', description: 'Allowed value variance % for "passed"' })
  @IsOptional()
  @IsNumberString()
  tolerance_pct?: string;
}

/** Manual GSTR-2B reconciliation (when no GST Suvidha Provider is connected, or to override). */
export class UpdateItcStatusDto {
  @ApiProperty({ enum: ITC_STATUSES })
  @IsIn(ITC_STATUSES)
  itc_status!: ItcStatus;

  @ApiPropertyOptional({ example: 'Taxable value differs by ₹12.40 in 2B' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  itc_remarks?: string;
}
