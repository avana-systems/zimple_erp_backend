import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateBinLocationDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  bin_code!: string;

  @ApiProperty({description: 'location_master id'})
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(30)
  zone?: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(20)
  aisle?: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(20)
  rack?: string;

  @ApiPropertyOptional({})
  @IsOptional()
  @IsString()
  @MaxLength(20)
  shelf?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateBinLocationDto extends PartialType(CreateBinLocationDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
