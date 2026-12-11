import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { HeldPurchaseBillQueryDto, HoldPurchaseBillDto } from './purchase-bill-pending.dto';
import { PurchaseBillPendingService } from './purchase-bill-pending.service';

@ApiTags('Purchase · Held bills')
@Controller('purchase-bill-pendings')
export class PurchaseBillPendingController {
  constructor(private readonly held: PurchaseBillPendingService) {}

  @Get()
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: '"Recall Held Bills": held purchase bills with count for the badge (?location_master_id=, ?account_master_id=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: HeldPurchaseBillQueryDto) {
    return this.held.list(user.businessId, query);
  }

  @Get(':ref')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'A held bill with the entry form as typed (payload)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string) {
    return this.held.get(user.businessId, ref);
  }

  @Put(':ref')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: '"Hold Bill (F6)": park the entry under a client-generated ref (replaces an existing hold). Save the invoice with pending_bill_ref to discard it.' })
  hold(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string, @Body() dto: HoldPurchaseBillDto) {
    return this.held.hold(user, ref, dto);
  }

  @Delete(':ref')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Discard a held bill' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('ref', ParseUUIDPipe) ref: string) {
    return this.held.remove(user, ref);
  }
}
