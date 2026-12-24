import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PosService } from '../sales-register/pos.service';
import { PosScanQueryDto, ProductSearchQueryDto, QuickPickQueryDto } from '../sales-register/sales-register.dto';
import { SalesRegisterService } from '../sales-register/sales-register.service';
import {
  ConvertSalesOrderRegisterDto,
  ImportQuotationQueryDto,
  OrderRegisterFilterDto,
  OrderRegisterQueryDto,
  PopularItemsQueryDto,
  PreviewSalesOrderRegisterDto,
  RefundSalesOrderAdvanceDto,
  SalesOrderAdvanceDto,
  SalesOrderAvailabilityQueryDto,
  SalesOrderContextQueryDto,
  SaveSalesOrderRegisterDto,
} from './sales-order-register.dto';
import { SalesOrderRegisterService } from './sales-order-register.service';

@ApiTags('Sales · Orders')
@Controller('sales-orders')
export class SalesOrderRegisterController {
  constructor(
    private readonly documents: SalesOrderRegisterService,
    private readonly pos: PosService,
    private readonly bills: SalesRegisterService,
  ) {}

  // ---------------------------------------------------------------- entry screen

  @Get('context')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({
    summary:
      'New Sales Order header: SO number (preview), date, FY + quarter, GSTN Active / e-invoice link, operator + role, pricing rules, advance payment modes + counters, held / open / due orders; with customer_master_id the customer card and Credit Avail. panel',
  })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesOrderContextQueryDto) {
    return this.documents.entryContext(user, query);
  }

  @Post('preview')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Order Summary (saves nothing): tier-priced lines, AVAIL. STOCK / shortfall, tiers, subtotal, order discount, GST, total, advance, balance, credit' })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: PreviewSalesOrderRegisterDto) {
    return this.documents.previewOrder(user, dto);
  }

  @Get('items/search')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Search Brand, Item Name, HSN… (ALT+S): POS product search plus AVAIL. STOCK (on hand − reserved) and tier pricing' })
  async itemSearch(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductSearchQueryDto) {
    const rows = (await this.bills.productSearch(user.businessId, query)) as Record<string, unknown>[];

    return this.documents.withOrderStock(user.businessId, query.location_master_id, rows);
  }

  @Get('items/scan')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Scan Barcode or SKU (F2): POS scan (item, lots, price, GST) plus AVAIL. STOCK (on hand − reserved) and tier pricing' })
  async itemScan(@CurrentUser() user: BusinessAuthUser, @Query() query: PosScanQueryDto) {
    const [row] = await this.documents.withOrderStock(user.businessId, query.location_master_id, [(await this.pos.scan(user, query)) as unknown as Record<string, unknown>]);

    return row;
  }

  @Get('items/popular')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Fast Pick / Popular Items: most-ordered items at the location by category tab, with SKU, rate, AVAIL. STOCK, low-stock flag and tiers' })
  popularItems(@CurrentUser() user: BusinessAuthUser, @Query() query: PopularItemsQueryDto) {
    return this.documents.popularItems(user.businessId, query);
  }

  @Get('items/quick-picks')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'POS quick-pick tiles by quick-pick group (hand-picked items; see items/popular for the order panel)' })
  quickPicks(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickPickQueryDto) {
    return this.pos.quickPicks(user.businessId, query);
  }

  @Get('items/availability')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'AVAIL. STOCK (on hand − reserved) and Tier Pricing (T1…Tn, rate + markdown off MRP) of items at a location' })
  availability(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesOrderAvailabilityQueryDto) {
    return this.documents.itemAvailability(user.businessId, query);
  }

  @Get('import/quotations')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Import Quotation: posted, unconverted, unexpired quotations (filter by customer / location / text)' })
  importableQuotations(@CurrentUser() user: BusinessAuthUser, @Query() query: ImportQuotationQueryDto) {
    return this.documents.importableQuotations(user.businessId, query);
  }

  @Get('import/quotations/:quotationId')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'A quotation as a new-order body (quoted rates, source_line_id, source_quotation_id) to edit and POST' })
  quotationForImport(@CurrentUser() user: BusinessAuthUser, @Param('quotationId', ParseUUIDPipe) quotationId: string) {
    return this.documents.quotationForImport(user.businessId, quotationId);
  }

  // ---------------------------------------------------------------- register / document

  @Get()
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({
    summary:
      'Sales Order Register & Fulfillment Tracker: customer + PO ref + GSTIN, due delivery, items / qty, total, fulfilment status (pending, dispatched, partially invoiced, invoiced, …), invoiced / unbilled qty and value, invoices, challans, advances, can_invoice / can_dispatch (status=held lists held orders)',
  })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: OrderRegisterQueryDto) {
    return this.documents.register(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({
    summary: 'Register tiles: active orders and order book value with change vs previous period; pending dispatch / dispatched / partial invoiced / completed; unbilled backlog; advance received',
  })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: OrderRegisterFilterDto) {
    return this.documents.summary(user.businessId, query);
  }

  @Get('export')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Export Excel: the filtered register as CSV (UTF-8, opens in Excel), up to 10,000 rows' })
  export(@CurrentUser() user: BusinessAuthUser, @Query() query: OrderRegisterQueryDto): Promise<StreamableFile> {
    return this.documents.exportCsv(user.businessId, query);
  }

  @Get('register-print')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Print Register: business header, filtered rows (up to 2,000) and totals' })
  registerPrint(@CurrentUser() user: BusinessAuthUser, @Query() query: OrderRegisterQueryDto) {
    return this.documents.registerPrint(user.businessId, query);
  }

  @Get(':id/print')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Print SO payload: seller, order, GST by rate, advances' })
  print(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.print(user.businessId, id);
  }

  @Get(':id/invoice-draft')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Convert to Invoice: POST /sales-registers body for what is still to invoice (order prices, schemes off; balance qty after a part bill); advances adjust automatically' })
  invoiceDraft(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.invoiceDraft(user.businessId, id);
  }

  @Get(':id/advances')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Advance receipts of the order with received / adjusted / refunded / balance' })
  advances(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.listAdvances(user.businessId, id);
  }

  @Post(':id/advances')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Advance Recd: receipt ADV/<FY>/<n> against a draft or confirmed order (counted in the counter shift)' })
  recordAdvance(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SalesOrderAdvanceDto) {
    return this.documents.recordAdvance(user, id, dto);
  }

  @Post(':id/advances/:advanceId/refund')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Refund the unadjusted balance of an advance receipt (paid out of the counter shift)' })
  refundAdvance(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('advanceId', ParseUUIDPipe) advanceId: string,
    @Body() dto: RefundSalesOrderAdvanceDto,
  ) {
    return this.documents.refundAdvance(user, id, advanceId, dto);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Order with lines (reserved / available stock, tiers), customer, source quotation, advances, credit, GST by rate' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Create: Hold Order (draft) or Confirm (post: true); both reserve free stock (short lines → RESERVATION_SHORT warnings); optional advance and source_quotation_id' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesOrderRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Replace a held (draft) order and re-reserve its stock; post: true confirms it' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveSalesOrderRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Confirm Sales Order (F8): re-reserves free stock for the delivery date (a hold may have lapsed or been short); short lines come back as RESERVATION_SHORT warnings' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/convert')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Convert the confirmed order into a draft: [sales_proforma, sales_delivery_challan] (Dispatch = sales_delivery_challan)' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertSalesOrderRegisterDto) {
    return this.documents.convert(user, id, dto.to);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Cancel a held or confirmed order (not while converted / billed, or while advance money is unrefunded); releases its reservations' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
