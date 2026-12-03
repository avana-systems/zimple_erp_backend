import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateSalesReturnTypeDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sales_return_type_name!: string;

  @ApiProperty({})
  @IsString()
  @MaxLength(20)
  sales_return_type_symbol!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(500)
  purpose?: string;

  @ApiPropertyOptional({description: 'Returned goods go back to sellable stock'})
  @IsOptional()
  @IsBoolean()
  restock_default?: boolean;
}

export class UpdateSalesReturnTypeDto extends PartialType(CreateSalesReturnTypeDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
