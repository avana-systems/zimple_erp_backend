import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, NotEquals } from 'class-validator';

const AMOUNT = /^\d{1,8}(\.\d{1,2})?$/;

export class UpdateLoyaltySettingDto {
  @ApiPropertyOptional({ description: 'Turn earning and redemption on or off' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;

  @ApiPropertyOptional({ example: '1', description: 'Points per ₹100 of bill value not paid with points' })
  @IsOptional()
  @Matches(AMOUNT, { message: 'points_per_100 must be a number like 1 or 2.5' })
  points_per_100?: string;

  @ApiPropertyOptional({ example: '1', description: 'Rupees one point is worth at redemption (> 0)' })
  @IsOptional()
  @Matches(AMOUNT, { message: 'point_value must be a number like 1 or 0.25' })
  point_value?: string;

  @ApiPropertyOptional({ example: '2', description: 'Earn multiplier on the customer\'s birthday (1 = off, 2 = double points)' })
  @IsOptional()
  @Matches(AMOUNT, { message: 'birthday_multiplier must be a number of at least 1' })
  birthday_multiplier?: string;

  @ApiPropertyOptional({ example: 100, description: 'Smallest balance a customer needs before redeeming' })
  @IsOptional()
  @IsInt()
  @Min(0)
  min_redeem_points?: number;
}

export class AdjustLoyaltyPointsDto {
  @ApiProperty({ example: 250, description: 'Points to add (positive) or take away (negative); not zero' })
  @IsInt()
  @NotEquals(0)
  @Min(-1_000_000)
  @Max(1_000_000)
  points!: number;

  @ApiProperty({ example: 'Goodwill for delayed delivery' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  note!: string;
}

export class LoyaltyHistoryQueryDto {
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
