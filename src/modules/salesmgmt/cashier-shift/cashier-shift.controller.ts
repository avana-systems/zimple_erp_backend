import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CashMovementDto, CloseShiftDto, DeclareTenderDto, OpenShiftDto, ShiftQueryDto } from './cashier-shift.dto';
import { CashierShiftService } from './cashier-shift.service';

@ApiTags('Sales · Shifts & till')
@Controller('cashier-shifts')
export class CashierShiftController {
  constructor(private readonly shifts: CashierShiftService) {}

  @Get()
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Shifts (?counter_master_id=&status=open for the current one)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ShiftQueryDto) {
    return this.shifts.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Shift with cash movements, declared tenders and expected amounts per payment mode' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.shifts.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Open a shift on a counter with a cash float (SRD 3.21)' })
  open(@CurrentUser() user: BusinessAuthUser, @Body() dto: OpenShiftDto) {
    return this.shifts.open(user, dto);
  }

  @Post(':id/cash-movements')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Cash in / cash out / no-sale drawer open (SRD: Cash Drawer)' })
  cashMovement(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CashMovementDto) {
    return this.shifts.cashMovement(user, id, dto);
  }

  @Put(':id/tenders')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Declare counted amounts per payment mode (SRD 3.17 tender reconciliation)' })
  declare(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclareTenderDto) {
    return this.shifts.declareTender(user, id, dto);
  }

  @Post(':id/close')
  @RequirePermission('salesmgmt.shift.manage')
  @ApiOperation({ summary: 'Close the shift with the counted cash; records expected vs counted' })
  close(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CloseShiftDto) {
    return this.shifts.close(user, id, dto);
  }
}
