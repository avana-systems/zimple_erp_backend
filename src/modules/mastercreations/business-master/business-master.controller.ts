import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser, OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequireBusiness, RequirePermission } from '../../../common/auth/decorators';
import { RegisterBusinessDto, SwitchBusinessDto, UpdateBusinessProfileDto } from './business-master.dto';
import { BusinessMasterService } from './business-master.service';

@ApiTags('Mastercreations · Business')
@ApiBearerAuth()
@Controller('business-masters')
export class BusinessMasterController {
  constructor(private readonly businesses: BusinessMasterService) {}

  @Post()
  @ApiOperation({ summary: 'Business Registration — create the business, start the plan trial, return tokens bound to it' })
  register(@CurrentUser() user: OwnerAuthUser, @Body() dto: RegisterBusinessDto) {
    return this.businesses.register(user, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Businesses owned by the signed-in owner (business picker)' })
  mine(@CurrentUser() user: OwnerAuthUser) {
    return this.businesses.listForOwner(user.ownerId);
  }

  @Post('switch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Switch the session to another owned business; returns new tokens' })
  switch(@CurrentUser() user: OwnerAuthUser, @Body() dto: SwitchBusinessDto) {
    return this.businesses.switch(user, dto.business_id);
  }

  // ---------- Initial Company Setup Wizard ----------

  @Get('current')
  @RequirePermission('settings.business.view')
  @ApiOperation({ summary: 'Current business profile and policies' })
  current(@CurrentUser() user: BusinessAuthUser) {
    return this.businesses.getById(user.businessId);
  }

  @Patch('current')
  @RequirePermission('settings.business.edit')
  @ApiOperation({ summary: 'Wizard step 1 / Settings: business profile, address, state and operating policies' })
  updateProfile(@CurrentUser() user: BusinessAuthUser, @Body() dto: UpdateBusinessProfileDto) {
    return this.businesses.updateProfile(user, dto);
  }

  @Get('current/setup-status')
  @RequirePermission('settings.business.view')
  @ApiOperation({ summary: 'Setup wizard checklist: which steps are done, and whether setup can be completed' })
  setupStatus(@CurrentUser() user: BusinessAuthUser) {
    return this.businesses.setupStatus(user.businessId);
  }

  @Post('current/complete-setup')
  @RequireBusiness()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Finish the setup wizard (owner only): business becomes active' })
  completeSetup(@CurrentUser() user: OwnerAuthUser & BusinessAuthUser) {
    return this.businesses.completeSetup(user);
  }
}
