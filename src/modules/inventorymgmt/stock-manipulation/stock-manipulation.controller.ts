import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateStockManipulationDto, StockManipulationQueryDto } from './stock-manipulation.dto';
import { StockManipulationService } from './stock-manipulation.service';

@ApiTags('Inventory · Stock adjustments')
@Controller('stock-manipulations')
export class StockManipulationController {
  constructor(private readonly adjustments: StockManipulationService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Stock adjustments, newest first' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: StockManipulationQueryDto) {
    return this.adjustments.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get a stock adjustment with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.adjustments.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.stock_adjustment.manage')
  @ApiOperation({ summary: 'Record and post an adjustment (damage, expiry, loss, excess found, …)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateStockManipulationDto) {
    return this.adjustments.create(user, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('inventorymgmt.stock_adjustment.manage')
  @ApiOperation({ summary: 'Cancel an adjustment by reversing its ledger rows' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.adjustments.cancel(user, id, dto);
  }
}
