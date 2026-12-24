import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { CreateLocationMasterDto, LocationQueryDto, UpdateLocationMasterDto } from './location-master.dto';
import { LocationMasterService } from './location-master.service';

const SAVE_ERRORS_400 = [
  'PHONE_INVALID',
  'GSTIN_INVALID',
  'GSTIN_AMBIGUOUS',
  'GSTIN_PAN_MISMATCH',
  'PAN_GSTIN_MISMATCH',
  'PAN_ENTITY_MISMATCH',
  'GSTIN_ENTITY_MISMATCH',
  'GSTIN_STATE_MISMATCH',
  'STATE_REQUIRED',
  'LEGAL_ENTITY_REQUIRED',
  'INACTIVE_REFERENCE',
];

const EXAMPLE_BRANCH = {
  id: 'l1…',
  location_master_code: 1,
  location_name: 'Primary Office - Mumbai',
  location_type_id: 't3…',
  location_type_name: 'Head Office',
  location_tag: 'HQ',
  list_subtitle: 'Head Office • 400021',
  legal_entity_master_id: 'e1…',
  gst_registration_id: 'g1…',
  email: 'mumbai.hq@zimpleerp.in',
  phone: '+919820145678',
  whatsapp: '+919820145678',
  is_whatsapp_same: true,
  address: 'Level 8, Maker Chambers IV, Nariman Point',
  city: 'Mumbai',
  pin: '400021',
  district: 'Mumbai City',
  state_code: '27',
  state_name: 'Maharashtra',
  state_label: 'Maharashtra (27)',
  country: 'India',
  gstin: '27AAACZ1234F1Z5',
  gstin_is_active: true,
  einvoice_enabled: false,
  ewaybill_enabled: true,
  permissions: { sale: false, purchase: true, stock: false, production: false },
  legal_entity: { id: 'e1…', legal_name: 'Zimple Retail Pvt Ltd', trade_name: null, pan: 'AAACZ1234F' },
  is_active: true,
};

@ApiTags('Mastercreations · Locations (branches)')
@Controller('location-masters')
export class LocationMasterController {
  constructor(private readonly locations: LocationMasterService) {}

  @Get()
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: 'Branch list ("Filter branches…"): type, HQ / WH / POS / MFG badge, "Office • 400001", state, GSTIN, legal entity' })
  @ApiDataResponse(200, 'Branches, by code', [EXAMPLE_BRANCH])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: LocationQueryDto) {
    return this.locations.list(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: '"4 active branches": counts by status and badge, plan location limit, whether "+ New Branch" can save' })
  @ApiDataResponse(200, 'Counts', { total: 4, active: 4, inactive: 0, by_tag: { HQ: 1, MFG: 1, POS: 1, WH: 1, OFC: 0 }, plan_limit: 5, can_add: true })
  summary(@CurrentUser() user: BusinessAuthUser) {
    return this.locations.summary(user.businessId);
  }

  @Get('gstin/:gstin')
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({
    summary: '"Verify GSTIN": format and check digit, state, PAN, matching legal entity, existing registration and branches using it',
    description: 'portal_configured=false means no GST Suvidha Provider is connected: only the format and check digit were verified.',
  })
  @ApiParam({ name: 'gstin', example: '27AAACZ1234F1Z5' })
  @ApiDataResponse(200, 'Valid GSTIN', {
    gstin: '27AAACZ1234F1Z5',
    valid: true,
    state_code: '27',
    state_name: 'Maharashtra',
    pan: 'AAACZ1234F',
    legal_entity: { id: 'e1…', legal_name: 'Zimple Retail Pvt Ltd', pan: 'AAACZ1234F' },
    gst_registration: { id: 'g1…', legal_entity_master_id: 'e1…', is_active: true, einvoice_enabled: false, ewaybill_enabled: true },
    used_by_locations: [{ id: 'l1…', location_master_code: 1, location_name: 'Primary Office - Mumbai' }],
    portal_configured: false,
    provider: 'unconfigured',
    portal_details: null,
    is_active_taxpayer: null,
  })
  @ApiErrorResponse(400, ['GSTIN_INVALID'], { message: 'Invalid GSTIN (format or check digit)', details: { code: 'GSTIN_INVALID', field: 'gstin' } })
  checkGstin(@CurrentUser() user: BusinessAuthUser, @Param('gstin') gstin: string) {
    return this.locations.checkGstin(user.businessId, gstin);
  }

  @Get(':id')
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: '"Edit Branch": the branch with type permissions, state, GSTIN, legal entity PAN, staff count and author names' })
  @ApiDataResponse(200, 'Branch', { ...EXAMPLE_BRANCH, employee_count: 6, employee_limit: null, created_by_name: 'Rajesh Sharma', updated_by_name: 'Rajesh Sharma' })
  @ApiErrorResponse(404, ['LOCATION_NOT_FOUND'], { message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.locations.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({
    summary: '"Save Branch": create a branch (counts against the plan limit)',
    description:
      'gstin: an existing registration of the business is reused, a new GSTIN is registered under the legal entity (effective today). ' +
      'The GSTIN sets the state. legal_entity_master_id may be left out when the GSTIN PAN or a single entity decides it.',
  })
  @ApiDataResponse(201, 'Branch created (plain row; GET /:id for the screen view)', { id: 'l1…', location_master_code: 5, location_name: 'Pune Factory' })
  @ApiErrorResponse(400, SAVE_ERRORS_400, { message: 'state_code is required without a GSTIN', details: { code: 'STATE_REQUIRED', field: 'state_code' } })
  @ApiErrorResponse(403, ['PLAN_LIMIT_REACHED'], { message: 'Your plan allows 5 locations. Upgrade to add more.', details: { code: 'PLAN_LIMIT_REACHED' } })
  @ApiErrorResponse(404, ['LOCATION_TYPE_NOT_FOUND', 'LEGAL_ENTITY_NOT_FOUND', 'GST_REGISTRATION_NOT_FOUND'], {
    message: 'Location type not found',
    details: { code: 'LOCATION_TYPE_NOT_FOUND' },
  })
  @ApiErrorResponse(409, ['LOCATION_NAME_TAKEN', 'GSTIN_STATE_TAKEN'], {
    message: 'A branch named "Pune Factory" already exists',
    details: { code: 'LOCATION_NAME_TAKEN', field: 'location_name', existing_id: 'l4…' },
  })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLocationMasterDto) {
    return this.locations.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({
    summary: '"Save Branch" on an edit: any subset of fields, or deactivate (is_active=false)',
    description: 'gstin "" stops billing under a GSTIN (send state_code to change the state). Reactivating counts against the plan limit.',
  })
  @ApiDataResponse(200, 'Branch updated', { id: 'l1…', location_master_code: 1, location_name: 'Primary Office - Mumbai' })
  @ApiErrorResponse(400, SAVE_ERRORS_400, { message: "Location state differs from the GSTIN's state", details: { code: 'GSTIN_STATE_MISMATCH', field: 'state_code' } })
  @ApiErrorResponse(403, ['PLAN_LIMIT_REACHED'], { message: 'Your plan allows 5 locations. Upgrade to add more.', details: { code: 'PLAN_LIMIT_REACHED' } })
  @ApiErrorResponse(404, ['LOCATION_NOT_FOUND'], { message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND' } })
  @ApiErrorResponse(409, ['LOCATION_NAME_TAKEN', 'GSTIN_STATE_TAKEN'], {
    message: 'The legal entity already has GSTIN 27AAACZ1234F1Z5 in this state',
    details: { code: 'GSTIN_STATE_TAKEN', field: 'gstin', existing_gstin: '27AAACZ1234F1Z5' },
  })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLocationMasterDto) {
    return this.locations.update(user, id, dto);
  }
}
