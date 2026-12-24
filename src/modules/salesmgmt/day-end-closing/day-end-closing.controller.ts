import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { SubmitShiftCloseDto } from '../cashier-shift/cashier-shift.dto';
import { CloseDayDto, DayEndQueryDto, DayEndReportQueryDto, ReopenDayDto, ZReportQueryDto } from './day-end-closing.dto';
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

/** Day-End Closing screen actions on one till shift (kept here: they close the day, which the shift module must not depend on). */
@ApiTags('Sales · Day end')
@Controller('cashier-shifts')
export class ShiftDayEndController {
  constructor(private readonly days: DayEndClosingService) {}

  @Get(':id/z-report')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Day End Report: X-report while open; archived Z-report once closed (KPI tiles, tender reconciliation net of float, GST summary, audit notes, bills, voids, returns, GST by rate, tenders, Khata, drawer, denominations)' })
  zReport(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: ZReportQueryDto) {
    return this.days.zReport(user.businessId, id, { live: query.live });
  }

  @Get(':id/z-report/export')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Export Z-Report (CSV): summary tiles, tender-wise reconciliation, GST by rate, audit notes' })
  zReportExport(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: ZReportQueryDto): Promise<StreamableFile> {
    return this.days.zReportCsv(user.businessId, id, { live: query.live });
  }

  @Post(':id/submit')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({
    summary:
      'Submit Cash & Close Day (F10): closes the shift (denominations, tenders, safe drop) and the business day when no other shift is open — atomically; close_day needs salesmgmt.day_end.manage',
  })
  submit(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SubmitShiftCloseDto) {
    return this.days.submitShift(user, id, dto);
  }
}
