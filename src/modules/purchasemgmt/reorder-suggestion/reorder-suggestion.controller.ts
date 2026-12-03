import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateReorderPurchaseOrdersDto, ReorderSuggestionQueryDto } from './reorder-suggestion.dto';
import { ReorderSuggestionService } from './reorder-suggestion.service';

@ApiTags('Purchase · Reorder')
@Controller('reorder-suggestions')
export class ReorderSuggestionController {
  constructor(private readonly reorder: ReorderSuggestionService) {}

  @Get()
  @RequirePermission('purchasemgmt.reorder.view')
  @ApiOperation({ summary: 'Items at or below minimum: on hand − reserved + on order, 30-day sales rate, suggested qty, supplier (SRD 4.12)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ReorderSuggestionQueryDto) {
    return this.reorder.suggestions(user.businessId, query);
  }

  @Post('purchase-orders')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Create draft purchase orders (one per supplier) from suggestions' })
  createOrders(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateReorderPurchaseOrdersDto) {
    return this.reorder.createOrders(user, dto);
  }
}
