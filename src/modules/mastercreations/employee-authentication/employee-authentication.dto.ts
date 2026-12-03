import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { IsPassword } from '../../../common/auth/password.decorator';

export class EmployeeLoginDto {
  @ApiProperty({ example: 1001, description: "The business's business_master_code (shown to the owner)" })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  business_master_code!: number;

  @ApiProperty({ example: 'ravi.s' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  username!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;

  @ApiPropertyOptional({ example: 'Counter 2 PC' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  device_label?: string;
}

export class EmployeeChangePasswordDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  current_password!: string;

  @IsPassword()
  new_password!: string;
}
