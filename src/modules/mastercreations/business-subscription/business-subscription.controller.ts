import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequireBusiness } from '../../../common/auth/decorators';
import { BusinessSubscriptionService } from './business-subscription.service';

@ApiTags('Mastercreations · Business subscription')
@RequireBusiness()
@Controller('business-subscription')
export class BusinessSubscriptionController {
  constructor(private readonly subscriptions: BusinessSubscriptionService) {}

  @Get()
  @ApiOperation({ summary: "Current business's plan, status, limits and usage" })
  current(@CurrentUser() user: BusinessAuthUser) {
    return this.subscriptions.getOverview(user.businessId);
  }
}
