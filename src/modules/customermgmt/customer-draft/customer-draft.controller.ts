import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { CustomerDraftQueryDto, SaveCustomerDraftDto, UpdateCustomerDraftDto } from './customer-draft.dto';
import { CustomerDraftService } from './customer-draft.service';

const EXAMPLE_DRAFT = {
  id: 'd71a…',
  customer_master_id: null,
  draft_title: 'Apex Logistics & Mart',
  payload: { customer_type: 'b2b_wholesale', customer_name: 'Apex Logistics & Mart', customer_phone: '+91 99100 88221' },
  updated_at: '2026-12-09T05:54:00.000Z',
};

@ApiTags('Customers · Drafts')
@Controller('customer-drafts')
export class CustomerDraftController {
  constructor(private readonly drafts: CustomerDraftService) {}

  @Get()
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({ summary: 'My saved customer drafts, newest first' })
  @ApiDataResponse(200, 'Drafts of the signed-in user', [EXAMPLE_DRAFT])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CustomerDraftQueryDto) {
    return this.drafts.list(user, query);
  }

  @Get(':id')
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({ summary: 'One draft, to load back into the form' })
  @ApiDataResponse(200, 'Draft', EXAMPLE_DRAFT)
  @ApiErrorResponse(404, ['DRAFT_NOT_FOUND'], { message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.get(user, id);
  }

  @Post()
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({
    summary: '"Save Draft" (Ctrl+S): store the form as typed, without validation',
    description: 'Submit it later with POST /customer-masters (or PATCH for an edit), then DELETE the draft. Up to 50 drafts per user; older ones are dropped.',
  })
  @ApiDataResponse(201, 'Draft saved', EXAMPLE_DRAFT)
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveCustomerDraftDto) {
    return this.drafts.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('customermgmt.customer.manage')
  @ApiOperation({ summary: 'Save over an existing draft' })
  @ApiDataResponse(200, 'Draft saved', EXAMPLE_DRAFT)
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerDraftDto) {
    return this.drafts.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('customermgmt.customer.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard a draft (do this after the customer is saved)' })
  @ApiResponse({ status: 204, description: 'Deleted (no body)' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.remove(user, id);
  }
}
