import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsNumberString, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

/** Move damaged stock out of sellable stock into quarantine (SRD 5.33). */
export class CreateQuarantineDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() location_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_child_barcode_id!: string;
  @ApiProperty({ example: '2' }) @IsNumberString() item_qty!: string;
  @ApiProperty({ example: 'Dented cans' }) @IsString() @IsNotEmpty() @MaxLength(300) reason!: string;
}

export class QuarantineActionDto {
  @ApiProperty({ example: '1' }) @IsNumberString() qty!: string;
  @ApiPropertyOptional({ example: 'Repacked' }) @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class QuarantineQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
  @ApiPropertyOptional({ enum: ['quarantined', 'closed'] }) @IsOptional() @IsIn(['quarantined', 'closed']) status?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  pageSize: number = 50;
}
