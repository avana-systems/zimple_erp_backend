import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsNumberString, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { SalesLineDto } from '../sales-document/sales-document.dto';

/** Create or replace a sales order (SRD 3.09-3.10); saved as draft unless post: true. */
export class SaveSalesOrderRegisterDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @ApiPropertyOptional({ example: 'Walk-in enquiry' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customer_name?: string;

  @ApiPropertyOptional({ example: '2026-12-03', description: 'Defaults to today' })
  @IsOptional()
  @IsDateString({ strict: true })
  order_date?: string;

  @ApiPropertyOptional({ example: '2026-12-20', description: 'Promised delivery date; reservations expire then' })
  @IsOptional()
  @IsDateString({ strict: true })
  expected_delivery_date?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sales_agent_master_id?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_charges?: string;

  @ApiPropertyOptional({ example: '0.00' })
  @IsOptional()
  @IsNumberString()
  other_discounts?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comments?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post?: boolean;

  @ApiProperty({ type: [SalesLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => SalesLineDto)
  lines!: SalesLineDto[];
}

export class ConvertSalesOrderRegisterDto {
  @ApiProperty({ enum: ['sales_proforma', 'sales_delivery_challan'] })
  @IsIn(['sales_proforma', 'sales_delivery_challan'])
  to!: 'sales_quotation' | 'sales_order' | 'sales_proforma' | 'sales_delivery_challan';
}
