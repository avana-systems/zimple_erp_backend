import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { ItemDraftQueryDto, SaveItemDraftDto, UpdateItemDraftDto } from './item-draft.dto';
import { ItemDraftService } from './item-draft.service';

const EXAMPLE_DRAFT = {
  id: '9c2e…',
  item_master_id: null,
  draft_title: 'Fortune Sunlite Refined Sunflower Oil 1L',
  payload: { item_name: 'Fortune Sunlite Refined Sunflower Oil 1L', item_tracking_type: 'simple', item_hsn: '1512' },
  updated_at: '2026-12-11T06:12:00.000Z',
};

@ApiTags('Inventory · Item drafts')
@Controller('item-drafts')
export class ItemDraftController {
  constructor(private readonly drafts: ItemDraftService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'My saved item drafts, newest first' })
  @ApiDataResponse(200, 'Drafts of the signed-in user', [EXAMPLE_DRAFT])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemDraftQueryDto) {
    return this.drafts.list(user, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'One draft, to load back into the form' })
  @ApiDataResponse(200, 'Draft', EXAMPLE_DRAFT)
  @ApiErrorResponse(404, ['DRAFT_NOT_FOUND'], { message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.get(user, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({
    summary: '"Save Draft" (Ctrl+S): store the item form as typed, without validation',
    description: 'Submit it later with POST /item-masters (or PATCH for an edit), then DELETE the draft. Up to 50 drafts per user; older ones are dropped. Drafts untouched for 90 days are deleted.',
  })
  @ApiDataResponse(201, 'Draft saved', EXAMPLE_DRAFT)
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveItemDraftDto) {
    return this.drafts.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Save over an existing draft' })
  @ApiDataResponse(200, 'Draft saved', EXAMPLE_DRAFT)
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemDraftDto) {
    return this.drafts.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard a draft ("Cancel / Reset", or after the item is saved)' })
  @ApiResponse({ status: 204, description: 'Deleted (no body)' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.remove(user, id);
  }
}
