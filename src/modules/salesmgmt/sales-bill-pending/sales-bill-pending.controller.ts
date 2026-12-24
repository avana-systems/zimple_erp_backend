import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { HoldBillDto, HeldBillQueryDto } from './sales-bill-pending.dto';
import { SalesBillPendingService } from './sales-bill-pending.service';

@ApiTags('Sales · Held bills')
@Controller('sales-bill-pendings')
export class SalesBillPendingController {
  constructor(private readonly held: SalesBillPendingService) {}

  @Get()
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Held / pending bills at a location or counter' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: HeldBillQueryDto) {
    return this.held.list(user.businessId, query);
  }

  @Get(':ref')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Recall a held bill: header, lines and `bill` ready for preview / save' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string) {
    return this.held.get(user.businessId, ref);
  }

  @Put(':ref')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Hold the cart under a client-generated ref (replaces an existing hold); bill it later with pending_bill_ref' })
  hold(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string, @Body() dto: HoldBillDto) {
    return this.held.hold(user, ref, dto);
  }

  @Delete(':ref')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Discard a held bill' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string) {
    return this.held.remove(user, ref);
  }
}
