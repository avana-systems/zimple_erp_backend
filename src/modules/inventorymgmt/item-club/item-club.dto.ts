import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsNumberString, IsOptional, IsUUID, ValidateNested } from 'class-validator';

export class ClubMemberDto {
  @ApiProperty({ format: 'uuid', description: 'Existing item to club under the master' }) @IsUUID() item_master_id!: string;
  @ApiPropertyOptional({ example: '1', description: 'Master units per one member unit (e.g. 0.5 for a half-size pack)' }) @IsOptional() @IsNumberString() conversion_qty?: string;
}

/** Master–slave product club (SRD 5.05-5.07): club existing products under a master item. */
export class SetClubMembersDto {
  @ApiProperty({ type: [ClubMemberDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ClubMemberDto)
  members!: ClubMemberDto[];
}
