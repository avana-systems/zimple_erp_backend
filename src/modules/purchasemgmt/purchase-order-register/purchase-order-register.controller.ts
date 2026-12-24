import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PurchaseDocumentQueryDto } from '../purchase-document/purchase-document.dto';
import {
  PreviewPurchaseOrderQueryDto,
  PreviewPurchaseOrderRegisterDto,
  PurchaseOrderRegisterFilterDto,
  PurchaseOrderRegisterQueryDto,
  SavePurchaseOrderRegisterDto,
} from './purchase-order-register.dto';
import { PurchaseOrderLedgerService } from './purchase-order-ledger.service';
import { PurchaseOrderRegisterService } from './purchase-order-register.service';

@ApiTags('Purchase · Orders')
@Controller('purchase-orders')
export class PurchaseOrderRegisterController {
  constructor(
    private readonly documents: PurchaseOrderRegisterService,
    private readonly ledger: PurchaseOrderLedgerService,
  ) {}

  @Get()
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Purchase orders (?location_master_id=, ?account_master_id=, ?status=, ?from=, ?to=, ?search=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseDocumentQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  // ---------------------------------------------------------------- Purchase Order Register & Procurement Ledger

  @Get('register')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({
    summary:
      'Purchase Order Register: PO no / date, supplier + GSTIN, expected delivery, items / units, PO total, status (Draft, Pending Approval, Issued / Open, Partial GRN (60%), ' +
      'GRN Received · To Bill, Billed & Closed, Cancelled), received / billed qty and %, open value, overdue days, GRNs, bills, actions (Receive GRN / Receive Balance, bill, issue, edit, cancel)',
  })
  register(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseOrderRegisterQueryDto) {
    return this.ledger.register(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({
    summary:
      'Register tiles: total POs and ordered procurement value with change vs previous period; GRN received (count, %), pending delivery, overdue; open commitments; estimated input GST',
  })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseOrderRegisterFilterDto) {
    return this.ledger.summary(user.businessId, query);
  }

  @Get('export')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Export Excel: the filtered register as CSV (UTF-8, opens in Excel), up to 10,000 rows' })
  export(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseOrderRegisterQueryDto): Promise<StreamableFile> {
    return this.ledger.exportCsv(user.businessId, query);
  }

  @Get('register-print')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Print Register: business header, filtered rows (up to 2,000) and totals' })
  registerPrint(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseOrderRegisterQueryDto) {
    return this.ledger.registerPrint(user.businessId, query);
  }

  @Post('preview')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({
    summary:
      'Live "PO Summary" without saving: GST per line, subtotal (taxable), input CGST/SGST/IGST, estimated ITC, net total, tax slabs, ' +
      'line margins and tiers, item stock / reorder status, approval badge and warnings (rate above MRP, sale below cost, unregistered supplier)',
  })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: PreviewPurchaseOrderRegisterDto, @Query() query: PreviewPurchaseOrderQueryDto) {
    return this.documents.previewOrder(user, dto, query.purchase_order_register_id);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'A purchase order with its lines (+ tiers), summary, estimated ITC, approval badge and item stock / reorder status' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Save a draft purchase order (post: true to post at once)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SavePurchaseOrderRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Get(':id/register-row')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'One register row (same shape as /purchase-orders/register), to refresh a row after an action' })
  registerRow(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.row(user.businessId, id);
  }

  @Get(':id/grn-draft')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({
    summary: '"Receive GRN" / "Receive Balance": POST /purchase-challans body for the quantity still to receive per PO line (order rates, MRP, GST), with ordered / received / balance and batch / expiry needs',
  })
  grnDraft(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.grnDraft(user.businessId, id);
  }

  @Put(':id')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Replace a draft (header and all lines)' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SavePurchaseOrderRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Issue the PO (F10): post the draft; 409 APPROVAL_REQUIRED when a rule covers the amount and no approval is in place' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Cancel; stock moved by this document is reversed' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
