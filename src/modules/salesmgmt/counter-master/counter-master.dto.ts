import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCounterMasterDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  counter_name!: string;

  @ApiProperty({description: 'location_master id'})
  @IsUUID()
  location_master_id!: string;

  @ApiPropertyOptional({description: 'Registered POS device'})
  @IsOptional()
  @IsString()
  @MaxLength(80)
  counter_device_id?: string;

  @ApiPropertyOptional({description: 'Receipt printer name / address'})
  @IsOptional()
  @IsString()
  @MaxLength(500)
  receipt_printer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  about?: string;
}

export class UpdateCounterMasterDto extends PartialType(CreateCounterMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
