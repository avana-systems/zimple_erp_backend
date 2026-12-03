import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateNatureOfGroupDto {
  @ApiProperty({ example: 'Example' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  nog_name!: string;

  @ApiProperty({description: 'Dr or Cr'})
  @IsString()
  @MaxLength(10)
  nog_symbol!: string;

  @ApiProperty({description: "'+' or '-'"})
  @IsString()
  @MaxLength(1)
  nog_operator!: string;
}

export class UpdateNatureOfGroupDto extends PartialType(CreateNatureOfGroupDto) {}
