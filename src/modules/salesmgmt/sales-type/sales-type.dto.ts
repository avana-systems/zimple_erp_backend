import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateSalesTypeDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  sales_type_name!: string;

  @ApiProperty({})
  @IsString()
  @MaxLength(20)
  sales_type_symbol!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(500)
  purpose?: string;
}

export class UpdateSalesTypeDto extends PartialType(CreateSalesTypeDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
