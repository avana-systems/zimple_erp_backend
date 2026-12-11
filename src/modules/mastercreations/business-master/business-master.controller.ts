import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { BusinessAuthUser, OwnerAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequireBusiness, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import {
  BusinessRegistrationDraftDto,
  RegisterBusinessDto,
  SwitchBusinessDto,
  UpdateBusinessProfileDto,
} from './business-master.dto';
import { CONSTITUTIONS_OF_BUSINESS } from '../legal-entity-master/legal-entity-master.interface';
import { INDUSTRY_CATEGORIES, POS_COUNTER_RANGES } from './business-master.interface';
import { BusinessMasterService } from './business-master.service';

const EXAMPLE_DRAFT = { business_name: 'Agarwal Wholesale & Retail Traders', pin: '400705' };

@ApiTags('Mastercreations · Business')
@ApiBearerAuth()
@Controller('business-masters')
export class BusinessMasterController {
  constructor(private readonly businesses: BusinessMasterService) {}

  // ---------- Business Registration (Business Details screen) ----------

  @Post()
  @ApiOperation({
    summary: 'Business Registration (step 2 of 2): Business Details screen',
    description:
      'Needs an owner token from POST /auth/verify-email or /auth/login. In one transaction: creates the business, ' +
      'its legal entity (name, PAN, constitution), the GST registration when has_gstin is not false, and a ' +
      '"Primary Office" location (Head Office type) at the registered address; starts the plan trial; clears the saved ' +
      'draft; returns new tokens bound to the business. PAN must equal GSTIN characters 3–12 and state_code its first two digits. ' +
      'Next: financial year, then POST /business-masters/current/complete-setup.',
  })
  @ApiDataResponse(201, 'Business registered; use the returned tokens from now on', {
    business: {
      id: 'b4c3…',
      business_master_code: 12,
      business_name: 'Agarwal Wholesale & Retail Traders',
      status: 'onboarding',
      industry_category: 'fmcg_wholesale_grocery',
      pos_counter_range: '2_5',
      address1: 'Shop No. 12, APMC Market Yard, Phase II',
      address2: 'Near Vashi Fruit Market',
      city: 'Navi Mumbai',
      pin: '400705',
      state_code: '27',
    },
    legal_entity: { id: 'e1…', legal_name: 'Agarwal Wholesale & Retail Traders', pan: 'AABCA9821F', constitution_of_business: 'sole_proprietorship' },
    gst_registration: { id: 'g1…', gstin: '27AABCA9821F1ZS', state_code: '27', registration_type: 'regular', einvoice_enabled: true, ewaybill_enabled: true },
    primary_location: { id: 'l1…', location_name: 'Primary Office', gst_registration_id: 'g1…', state_code: '27' },
    subscription: { status: 'trialing', plan_code: 'growth', trial_ends_at: '2026-12-23T00:00:00.000Z' },
    tokens: { access_token: 'eyJ…', refresh_token: 'eyJ…', token_type: 'Bearer', expires_in: 900 },
  })
  @ApiErrorResponse(400, ['GSTIN_INVALID', 'GSTIN_PAN_MISMATCH', 'GSTIN_STATE_MISMATCH', 'STATE_UNKNOWN'], {
    message: "State must match the GSTIN's state code",
    details: { code: 'GSTIN_STATE_MISMATCH', field: 'state_code', expected: '27' },
  })
  @ApiErrorResponse(403, ['ACCOUNT_NOT_VERIFIED'], {
    message: 'Verify your account before registering a business',
    details: { code: 'ACCOUNT_NOT_VERIFIED' },
  })
  register(@CurrentUser() user: OwnerAuthUser, @Body() dto: RegisterBusinessDto) {
    return this.businesses.register(user, dto);
  }

  @Get('registration-options')
  @ApiOperation({ summary: 'Dropdown values for the Business Details screen (value is sent, label is shown)' })
  @ApiDataResponse(200, 'Option lists', {
    constitutions_of_business: CONSTITUTIONS_OF_BUSINESS,
    industry_categories: INDUSTRY_CATEGORIES,
    pos_counter_ranges: POS_COUNTER_RANGES,
    gst_registration_types: [
      { value: 'regular', label: 'Regular' },
      { value: 'composition', label: 'Composition Scheme' },
    ],
  })
  registrationOptions() {
    return this.businesses.registrationOptions();
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('gstin/:gstin')
  @ApiOperation({
    summary: '"Auto-fetch from GST Portal": validate a GSTIN and return its state and PAN to auto-fill the form',
    description:
      'Checks the format and check digit (drives the "Verified" badge). Legal name, status and address come from the GST ' +
      'portal provider when one is connected (portal_configured=true); until then portal_details is null.',
  })
  @ApiParam({ name: 'gstin', example: '27AABCA9821F1ZS', description: '15-character GSTIN, any case' })
  @ApiDataResponse(200, 'Valid GSTIN', {
    gstin: '27AABCA9821F1ZS',
    valid: true,
    state_code: '27',
    state_name: 'Maharashtra',
    pan: 'AABCA9821F',
    portal_configured: false,
    portal_details: null,
  })
  @ApiErrorResponse(400, ['GSTIN_INVALID'], { message: 'Invalid GSTIN', details: { code: 'GSTIN_INVALID', field: 'gstin' } })
  lookupGstin(@Param('gstin') gstin: string) {
    return this.businesses.lookupGstin(gstin);
  }

  @Get('registration-draft')
  @ApiOperation({ summary: 'The Business Details form saved with "Save as Draft" (null if none)' })
  @ApiDataResponse(200, 'Saved draft, or { draft: null }', { draft: EXAMPLE_DRAFT })
  getDraft(@CurrentUser() user: OwnerAuthUser) {
    return this.businesses.getRegistrationDraft(user.ownerId);
  }

  @Put('registration-draft')
  @ApiOperation({
    summary: '"Save as Draft": store the partly filled Business Details form',
    description: 'Stored as-is (no validation) and replaces any earlier draft. One draft per owner.',
  })
  @ApiDataResponse(200, 'Draft saved', { draft: EXAMPLE_DRAFT })
  saveDraft(@CurrentUser() user: OwnerAuthUser, @Body() dto: BusinessRegistrationDraftDto) {
    return this.businesses.saveRegistrationDraft(user.ownerId, dto.draft);
  }

  @Delete('registration-draft')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard the saved draft (it is also cleared when the business is registered)' })
  @ApiResponse({ status: 204, description: 'Draft discarded (no body)' })
  clearDraft(@CurrentUser() user: OwnerAuthUser) {
    return this.businesses.clearRegistrationDraft(user.ownerId);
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
