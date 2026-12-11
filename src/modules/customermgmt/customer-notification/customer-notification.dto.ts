import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import {
  CUSTOMER_NOTIFICATION_STATUSES,
  CUSTOMER_NOTIFICATION_TYPES,
  CustomerNotificationStatus,
  CustomerNotificationType,
} from './customer-notification.interface';

export class CustomerNotificationQueryDto {
  @IsOptional()
  @IsUUID()
  customer_master_id?: string;

  @IsOptional()
  @IsIn(CUSTOMER_NOTIFICATION_TYPES)
  notification_type?: CustomerNotificationType;

  @IsOptional()
  @IsIn(CUSTOMER_NOTIFICATION_STATUSES)
  status?: CustomerNotificationStatus;

  /** @example 1 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  /** @example 50 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
