import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

/** Put an item in a bin (SRD 5.32). */
export class AssignBinDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() item_master_id!: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() bin_location_id!: string;
  @ApiPropertyOptional({ default: false, description: 'Default bin for picking / put-away at that location' }) @IsOptional() @IsBoolean() is_default?: boolean;
}

export class BinAssignmentQueryDto {
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() item_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() location_master_id?: string;
  @ApiPropertyOptional({ format: 'uuid' }) @IsOptional() @IsUUID() bin_location_id?: string;
}
