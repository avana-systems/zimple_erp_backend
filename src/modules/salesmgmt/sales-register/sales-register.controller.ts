import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import {
  CollectPaymentDto,
  CreateSalesBillDto,
  PrintQueryDto,
  ProductSearchQueryDto,
  SyncSalesBillsDto,
  SyncStatusQueryDto,
  UpdateEinvoiceDto,
  UpdateStatusControlDto,
} from './sales-register.dto';
import { SalesRegisterService } from './sales-register.service';

@ApiTags('Sales · POS billing')
@Controller()
export class SalesRegisterController {
  constructor(private readonly bills: SalesRegisterService) {}

  @Get('pos/product-search')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'POS product search with on-hand lots and prices at the location' })
  productSearch(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductSearchQueryDto) {
    return this.bills.productSearch(user.businessId, query);
  }

  @Get('pos/sync-status')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Server time, last bill, offline / flagged bill counts and open shift of a counter' })
  syncStatus(@CurrentUser() user: BusinessAuthUser, @Query() query: SyncStatusQueryDto) {
    return this.bills.syncStatus(user.businessId, query);
  }

  @Get('sales-registers')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'Sales register (SRD 3.02)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesRegisterQueryDto) {
    return this.bills.list(user.businessId, query);
  }

  @Get('sales-registers/:id')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'Sales invoice details: lines, payments, delivery status (SRD 3.03)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bills.getDetail(user.businessId, id);
  }

  @Get('sales-registers/:id/print')
  @RequirePermission('salesmgmt.bill.view')
  @ApiOperation({ summary: 'Invoice preview / reprint payload with tax summary (?reprint=true counts a reprint)' })
  print(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: PrintQueryDto) {
    return this.bills.print(user, id, query.reprint === 'true');
  }

  @Post('sales-registers')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Bill at the POS (posted at once): lots picked FEFO, split payments, credit, credit notes' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesBillDto) {
    return this.bills.create(user, dto);
  }

  @Post('pos/bills/preview')
  @HttpCode(200)
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({
    summary: 'Live cart (nothing saved): lines with lots, schemes, coupon, bill discount before GST, GST slab split, rounding, savings, tender / change, blockers',
  })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesBillDto) {
    return this.bills.preview(user, dto);
  }

  @Put('sales-registers/:id/einvoice')
  @RequirePermission('salesmgmt.einvoice.manage')
  @ApiOperation({ summary: 'Record IRN / ack / signed QR and e-way bill for a B2B bill (until a GSP is connected)' })
  einvoice(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEinvoiceDto) {
    return this.bills.updateEinvoice(user, id, dto);
  }

  @Post('sales-registers/sync')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Upload offline bills (idempotent by client_bill_uuid)' })
  sync(@CurrentUser() user: BusinessAuthUser, @Body() dto: SyncSalesBillsDto) {
    return this.bills.sync(user, dto);
  }

  @Post('sales-registers/:id/payments')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Collect payment against a credit / part-paid bill' })
  collect(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CollectPaymentDto) {
    return this.bills.collectPayment(user, id, dto);
  }

  @Patch('sales-registers/:id/status-control')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Order lifecycle: received, packed, dispatched, delivered (OTP), payment complete' })
  statusControl(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStatusControlDto) {
    return this.bills.updateStatusControl(user, id, dto);
  }

  @Post('sales-registers/:id/cancel')
  @RequirePermission('salesmgmt.bill.cancel')
  @ApiOperation({ summary: 'Void a bill: stock, credit notes and commission are reversed' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.bills.cancel(user, id, dto);
  }
}
