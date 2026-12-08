import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { PAN_PATTERN } from '../../../common/utils/gst.util';
import { CONSTITUTION_VALUES, ConstitutionOfBusiness } from './legal-entity-master.interface';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class CreateLegalEntityMasterDto {
  @ApiProperty({ example: 'Aditya Traders Private Limited' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  legal_name!: string;

  @ApiPropertyOptional({ example: 'Aditya Traders' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  trade_name?: string;

  @ApiPropertyOptional({ example: 'AAPFU0939F' })
  @IsOptional()
  @Transform(upper)
  @Matches(PAN_PATTERN, { message: 'pan must be a valid PAN (AAAAA9999A)' })
  pan?: string;

  @ApiPropertyOptional({ example: 'U52100KA2020PTC123456' })
  @IsOptional()
  @Transform(upper)
  @Length(21, 21)
  cin?: string;

  @ApiPropertyOptional({ enum: CONSTITUTION_VALUES, example: 'sole_proprietorship' })
  @IsOptional()
  @IsIn(CONSTITUTION_VALUES)
  constitution_of_business?: ConstitutionOfBusiness;
}

export class UpdateLegalEntityMasterDto extends PartialType(CreateLegalEntityMasterDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  is_active?: boolean;
}
