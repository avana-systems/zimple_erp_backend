import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { AdjustLoyaltyPointsDto, LoyaltyHistoryQueryDto, UpdateLoyaltySettingDto } from './customer-loyalty.dto';
import { CustomerLoyaltyService } from './customer-loyalty.service';

const EXAMPLE_SETTINGS = { is_enabled: true, points_per_100: '1.00', point_value: '1.00', birthday_multiplier: '2.00', min_redeem_points: 100 };

@ApiTags('Customers · Loyalty')
@Controller()
export class CustomerLoyaltyController {
  constructor(private readonly loyalty: CustomerLoyaltyService) {}

  @Get('loyalty-settings')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Loyalty rules: earn rate, point value, birthday multiplier, minimum to redeem' })
  @ApiDataResponse(200, 'Settings (created with defaults on first read)', EXAMPLE_SETTINGS)
  settings(@CurrentUser() user: BusinessAuthUser) {
    return this.loyalty.settings(user.businessId);
  }

  @Patch('loyalty-settings')
  @RequirePermission('settings.business.edit')
  @ApiOperation({ summary: 'Change the loyalty rules (applies to bills from now on)' })
  @ApiDataResponse(200, 'Settings saved', EXAMPLE_SETTINGS)
  updateSettings(@CurrentUser() user: BusinessAuthUser, @Body() dto: UpdateLoyaltySettingDto) {
    return this.loyalty.updateSettings(user, dto);
  }

  @Get('customer-masters/:id/loyalty')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: '"Loyalty Tier & Rewards": points balance, rupee value redeemable at billing, rules' })
  @ApiDataResponse(200, 'Balance', { points: 1840, value: '1840.00', can_redeem: true, settings: EXAMPLE_SETTINGS })
  summary(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.loyalty.summary(user.businessId, id);
  }

  @Get('customer-masters/:id/loyalty/history')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Points history: earned, redeemed, reversed and adjusted, newest first' })
  history(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: LoyaltyHistoryQueryDto) {
    return this.loyalty.history(user.businessId, id, query);
  }

  @Post('customer-masters/:id/loyalty/adjust')
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({ summary: 'Add or take away points by hand, with a reason' })
  @ApiDataResponse(201, 'New balance and the ledger entry', { points: 2090, entry: { entry_type: 'adjust', points: 250, balance_after: 2090, note: 'Goodwill' } })
  @ApiErrorResponse(409, ['LOYALTY_INSUFFICIENT'], { message: 'Only 120 points available', details: { code: 'LOYALTY_INSUFFICIENT', balance: 120 } })
  adjust(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AdjustLoyaltyPointsDto) {
    return this.loyalty.adjust(user, id, dto);
  }
}
