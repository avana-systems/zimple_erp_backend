import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreatePhysicalStockTakingDto, PhysicalStockTakingQueryDto, UpsertStockCountLinesDto } from './physical-stock-taking.dto';
import { PhysicalStockTakingService } from './physical-stock-taking.service';

@ApiTags('Inventory · Stock count')
@Controller('physical-stock-takings')
export class PhysicalStockTakingController {
  constructor(private readonly counts: PhysicalStockTakingService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List physical stock counts' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PhysicalStockTakingQueryDto) {
    return this.counts.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'A stock count with its lines and variances' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.counts.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.stock_take.manage')
  @ApiOperation({ summary: 'Start a stock count at a location (draft)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreatePhysicalStockTakingDto) {
    return this.counts.create(user, dto);
  }

  @Put(':id/lines')
  @RequirePermission('inventorymgmt.stock_take.manage')
  @ApiOperation({ summary: 'Add or overwrite counted lots' })
  upsertLines(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpsertStockCountLinesDto) {
    return this.counts.upsertLines(user, id, dto);
  }

  @Delete(':id/lines/:lineId')
  @RequirePermission('inventorymgmt.stock_take.manage')
  @ApiOperation({ summary: 'Remove a counted line from an open stock count' })
  removeLine(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('lineId', ParseUUIDPipe) lineId: string) {
    return this.counts.removeLine(user, id, lineId);
  }

  @Post(':id/post')
  @RequirePermission('inventorymgmt.stock_take.manage')
  @ApiOperation({ summary: 'Post variances (counted − system) into stock' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.counts.post(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('inventorymgmt.stock_take.manage')
  @ApiOperation({ summary: 'Cancel a count; a posted one is reversed' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.counts.cancel(user, id, dto);
  }
}
