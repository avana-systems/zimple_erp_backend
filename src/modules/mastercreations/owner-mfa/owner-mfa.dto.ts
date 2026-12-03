import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length, Matches } from 'class-validator';

export class EnableMfaDto {
  @ApiProperty({ example: '123456', description: '6-digit code from the authenticator app' })
  @Matches(/^\d{6}$/, { message: 'code must be 6 digits' })
  code!: string;
}

export class ConfirmMfaActionDto {
  @ApiProperty({ description: 'Current account password' })
  @IsString()
  @IsNotEmpty()
  password!: string;

  @ApiProperty({ example: '123456', description: 'Authenticator code or a recovery code' })
  @IsString()
  @Length(6, 12)
  code!: string;
}
