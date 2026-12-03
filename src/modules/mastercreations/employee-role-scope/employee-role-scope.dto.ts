import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class GrantEmployeeRoleDto {
  @ApiProperty({ format: 'uuid', description: 'role_master id' })
  @IsUUID()
  role_master_id!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Restrict to one location; omit for all locations' })
  @IsOptional()
  @IsUUID()
  location_master_id?: string;

  @ApiPropertyOptional({ example: '2026-12-31T18:30:00Z', description: 'Temporary grant: access ends at this time' })
  @IsOptional()
  @IsDateString()
  valid_to?: string;

  @ApiPropertyOptional({ example: 'Covering for the store manager' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
