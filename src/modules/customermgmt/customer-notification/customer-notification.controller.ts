import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse } from '../../../common/decorators/api-envelope.decorator';
import { CustomerNotificationQueryDto } from './customer-notification.dto';
import { CustomerNotificationService } from './customer-notification.service';

@ApiTags('Customers · Campaigns')
@Controller('customer-notifications')
export class CustomerNotificationController {
  constructor(private readonly notifications: CustomerNotificationService) {}

  @Get()
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'WhatsApp messages sent to customers (birthday, anniversary, statements), newest first' })
  @ApiDataResponse(200, 'Message log', {
    data: [
      {
        id: '0b8e…',
        customer_master_id: '5f1c…',
        notification_type: 'birthday_greeting',
        period_key: '2026',
        destination: '+919845012345',
        status: 'dry_run',
        provider: 'gupshup',
        provider_message_id: null,
        attempts: 1,
        error: null,
        sent_at: '2026-12-09T03:30:00.000Z',
      },
    ],
    total: 1,
    page: 1,
    limit: 50,
  })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CustomerNotificationQueryDto) {
    return this.notifications.list(user.businessId, query);
  }
}
