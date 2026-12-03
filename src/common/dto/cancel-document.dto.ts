import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Body of POST …/:id/cancel on stock and purchase documents. */
export class CancelDocumentDto {
  @ApiProperty({ example: 'Entered twice' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  cancel_reason!: string;
}
