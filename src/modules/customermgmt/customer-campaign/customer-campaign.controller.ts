import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse } from '../../../common/decorators/api-envelope.decorator';
import { RunCampaignDto, UpdateCustomerCampaignSettingDto } from './customer-campaign.dto';
import { DEFAULT_ANNIVERSARY_MESSAGE, DEFAULT_BIRTHDAY_MESSAGE } from './customer-campaign.interface';
import { CustomerCampaignService } from './customer-campaign.service';

const EXAMPLE_SETTINGS = {
  birthday_enabled: true,
  birthday_message: DEFAULT_BIRTHDAY_MESSAGE,
  anniversary_enabled: true,
  anniversary_days_before: 3,
  anniversary_message: DEFAULT_ANNIVERSARY_MESSAGE,
  monthly_statement_enabled: true,
};

@ApiTags('Customers · Campaigns')
@Controller()
export class CustomerCampaignController {
  constructor(private readonly campaigns: CustomerCampaignService) {}

  @Get('customer-campaign-settings')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({
    summary: 'Automatic WhatsApp messages: birthday wishes, anniversary wishes, monthly statement',
    description:
      'Sent by the hourly scheduler in the business time zone: greetings from 09:00, monthly statements (last month, to customers with e-Bill auto on) from 08:00 on the 1st. Placeholders: {customer_name}, {business_name}, {points}, {date}.',
  })
  @ApiDataResponse(200, 'Settings (created with defaults on first read: greetings off, monthly statement on)', EXAMPLE_SETTINGS)
  settings(@CurrentUser() user: BusinessAuthUser) {
    return this.campaigns.settings(user.businessId);
  }

  @Patch('customer-campaign-settings')
  @RequirePermission('settings.business.edit')
  @ApiOperation({ summary: 'Switch automatic messages on or off and change their wording' })
  @ApiDataResponse(200, 'Settings saved', EXAMPLE_SETTINGS)
  updateSettings(@CurrentUser() user: BusinessAuthUser, @Body() dto: UpdateCustomerCampaignSettingDto) {
    return this.campaigns.updateSettings(user, dto);
  }

  @Post('customer-campaigns/run')
  @RequirePermission('settings.business.edit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Run a campaign job now for this business',
    description:
      'Ignores the on/off switch and the send hour. Customers already messaged for the period (this year for greetings, the month for statements) are skipped, so it is safe to repeat. dry_run counts messages logged instead of sent because the gateway has no real credentials.',
  })
  @ApiDataResponse(200, 'Run summary', {
    job: 'birthday_greeting',
    date: '2026-12-09',
    period_key: '2026',
    matched: 3,
    sent: 0,
    dry_run: 2,
    skipped: 1,
    failed: 0,
    failures: [],
  })
  run(@CurrentUser() user: BusinessAuthUser, @Body() dto: RunCampaignDto) {
    return this.campaigns.runNow(user, dto);
  }
}
