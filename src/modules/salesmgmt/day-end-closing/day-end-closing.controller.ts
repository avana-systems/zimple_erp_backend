import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CloseDayDto, DayEndQueryDto, DayEndReportQueryDto, ReopenDayDto } from './day-end-closing.dto';
import { DayEndClosingService } from './day-end-closing.service';

@ApiTags('Sales · Day end')
@Controller('day-end-closings')
export class DayEndClosingController {
  constructor(private readonly days: DayEndClosingService) {}

  @Get()
  @RequirePermission('salesmgmt.report.view')
  @ApiOperation({ summary: 'List day-end closings by location and date' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: DayEndQueryDto) {
    return this.days.list(user.businessId, query);
  }

  @Get('report')
  @RequirePermission('salesmgmt.report.view')
  @ApiOperation({ summary: 'Day-end report: sales, returns, voids, tenders, tax by rate, sales types, top items, shifts (SRD 3.19)' })
  report(@CurrentUser() user: BusinessAuthUser, @Query() query: DayEndReportQueryDto) {
    return this.days.report(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.report.view')
  @ApiOperation({ summary: 'Get a day-end closing with its snapshot totals' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.days.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.day_end.manage')
  @ApiOperation({ summary: 'Close a business day at a location (all shifts must be closed) (SRD 3.18)' })
  close(@CurrentUser() user: BusinessAuthUser, @Body() dto: CloseDayDto) {
    return this.days.close(user, dto);
  }

  @Post(':id/reopen')
  @RequirePermission('salesmgmt.day_end.manage')
  @ApiOperation({ summary: 'Reopen a closed day' })
  reopen(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReopenDayDto) {
    return this.days.reopen(user, id, dto);
  }
}
