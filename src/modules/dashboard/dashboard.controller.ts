import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../common/auth/decorators';
import { DashboardExpiryQueryDto, DashboardListQueryDto, DashboardQueryDto, DashboardSalesFeedQueryDto, SetDailyTargetDto } from './dashboard.dto';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @RequirePermission('mis.dashboard.view')
  @ApiOperation({ summary: 'Header + KPI cards + alerts: FY/quarter, sales vs last week with tender split, purchases, margin, debtors/creditors ageing, GST, ITC, e-way/e-invoice compliance' })
  overview(@CurrentUser() user: BusinessAuthUser, @Query() query: DashboardQueryDto) {
    return this.dashboard.overview(user, query);
  }

  @Get('locations')
  @RequirePermission('mis.dashboard.view')
  @ApiOperation({ summary: 'Multi-entity & depot performance ledger: per location target, MTD revenue, GST, stock turn, outstanding, health' })
  locations(@CurrentUser() user: BusinessAuthUser, @Query() query: DashboardQueryDto) {
    return this.dashboard.locations(user, query);
  }

  @Put('locations/:id/daily-target')
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'Set (or clear with null) a location’s daily net sales target' })
  setDailyTarget(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetDailyTargetDto) {
    return this.dashboard.setDailyTarget(user, id, dto);
  }

  @Get('stock-alerts')
  @RequirePermission('mis.dashboard.view')
  @ApiOperation({ summary: 'Stock buffer warnings: items below their reorder minimum, critical first, with lead time and supplier' })
  stockAlerts(@CurrentUser() user: BusinessAuthUser, @Query() query: DashboardListQueryDto) {
    return this.dashboard.stockAlerts(user, query);
  }

  @Get('expiring-batches')
  @RequirePermission('mis.dashboard.view')
  @ApiOperation({ summary: 'In-stock lots expiring within from_days..to_days, value at risk (cost and MRP), supplier for RTV' })
  expiringBatches(@CurrentUser() user: BusinessAuthUser, @Query() query: DashboardExpiryQueryDto) {
    return this.dashboard.expiringBatches(user, query);
  }

  @Get('sales-feed')
  @RequirePermission('mis.dashboard.view')
  @ApiOperation({ summary: 'Live sales ledger & GST e-invoice feed for a day, filterable by HSN' })
  salesFeed(@CurrentUser() user: BusinessAuthUser, @Query() query: DashboardSalesFeedQueryDto) {
    return this.dashboard.salesFeed(user, query);
  }
}
