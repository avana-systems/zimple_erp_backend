import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { LocationDraftQueryDto, SaveLocationDraftDto, UpdateLocationDraftDto } from './location-draft.dto';
import { LocationDraftService } from './location-draft.service';

const EXAMPLE_DRAFT = {
  id: 'd71a…',
  location_master_id: null,
  draft_title: 'Pune Factory',
  payload: { location_name: 'Pune Factory', location_type_id: 't5…', pin: '411019' },
  updated_at: '2026-12-24T05:54:00.000Z',
};

@ApiTags('Mastercreations · Locations (branches)')
@Controller('location-drafts')
export class LocationDraftController {
  constructor(private readonly drafts: LocationDraftService) {}

  @Get()
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'My saved branch drafts, newest first' })
  @ApiDataResponse(200, 'Drafts of the signed-in user', [EXAMPLE_DRAFT])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: LocationDraftQueryDto) {
    return this.drafts.list(user, query);
  }

  @Get(':id')
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'One draft, to load back into the form' })
  @ApiDataResponse(200, 'Draft', EXAMPLE_DRAFT)
  @ApiErrorResponse(404, ['DRAFT_NOT_FOUND'], { message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.get(user, id);
  }

  @Post()
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({
    summary: '"Save as Draft": store the branch form as typed, without validation',
    description: 'Submit it later with POST /location-masters (or PATCH for an edit), then DELETE the draft. Up to 20 drafts per user; older ones are dropped.',
  })
  @ApiDataResponse(201, 'Draft saved', EXAMPLE_DRAFT)
  @ApiErrorResponse(404, ['LOCATION_NOT_FOUND'], { message: 'Location not found', details: { code: 'LOCATION_NOT_FOUND', field: 'location_master_id' } })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveLocationDraftDto) {
    return this.drafts.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'Save over an existing draft' })
  @ApiDataResponse(200, 'Draft saved', EXAMPLE_DRAFT)
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLocationDraftDto) {
    return this.drafts.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('mastercreations.location.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard a draft (do this after the branch is saved)' })
  @ApiResponse({ status: 204, description: 'Deleted (no body)' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.remove(user, id);
  }
}
