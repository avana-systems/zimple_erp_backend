import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PopularItemsQueryDto, RefundSalesOrderAdvanceDto, SalesOrderAdvanceDto, SalesOrderAvailabilityQueryDto } from '../sales-order-register/sales-order-register.dto';
import { SalesOrderRegisterService } from '../sales-order-register/sales-order-register.service';
import { PosService } from '../sales-register/pos.service';
import { PosScanQueryDto, ProductSearchQueryDto, QuickPickQueryDto } from '../sales-register/sales-register.dto';
import { SalesRegisterService } from '../sales-register/sales-register.service';
import {
  ConvertSalesProformaRegisterDto,
  CreateProformaFromOrderDto,
  ImportableOrdersQueryDto,
  ProformaContextQueryDto,
  ProformaRegisterFilterDto,
  ProformaRegisterQueryDto,
  SaveSalesProformaRegisterDto,
  SendSalesProformaWhatsAppDto,
} from './sales-proforma-register.dto';
import { SalesProformaRegisterService } from './sales-proforma-register.service';

@ApiTags('Sales · Proforma invoices')
@Controller('sales-proformas')
export class SalesProformaRegisterController {
  constructor(
    private readonly documents: SalesProformaRegisterService,
    private readonly orders: SalesOrderRegisterService,
    private readonly pos: PosService,
    private readonly bills: SalesRegisterService,
  ) {}

  // ---------------------------------------------------------------- entry screen: items (for proforma users without SO / bill permissions)

  @Get('items/search')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Search Brand, Item Name, HSN… (ALT+S): product search with HSN, MRP, rate, AVAIL. STOCK (on hand − reserved) and tier pricing' })
  async itemSearch(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductSearchQueryDto) {
    const rows = (await this.bills.productSearch(user.businessId, query)) as Record<string, unknown>[];

    return this.orders.withOrderStock(user.businessId, query.location_master_id, rows);
  }

  @Get('items/scan')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Scan Barcode or SKU (F2): item, lots, price, GST plus AVAIL. STOCK and tier pricing' })
  async itemScan(@CurrentUser() user: BusinessAuthUser, @Query() query: PosScanQueryDto) {
    const [row] = await this.orders.withOrderStock(user.businessId, query.location_master_id, [(await this.pos.scan(user, query)) as unknown as Record<string, unknown>]);

    return row;
  }

  @Get('items/popular')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Fast Pick / Popular Items: most-ordered items at the location with SKU, rate, AVAIL. STOCK, low-stock flag ("Low: 24") and tiers' })
  popularItems(@CurrentUser() user: BusinessAuthUser, @Query() query: PopularItemsQueryDto) {
    return this.orders.popularItems(user.businessId, query);
  }

  @Get('items/quick-picks')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'POS quick-pick tiles by quick-pick group' })
  quickPicks(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickPickQueryDto) {
    return this.pos.quickPicks(user.businessId, query);
  }

  @Get('items/availability')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'AVAIL. STOCK and Tier Pricing panel (T1…Tn: Qty ≥, rate, markdown % off MRP) of items at a location' })
  availability(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesOrderAvailabilityQueryDto) {
    return this.orders.itemAvailability(user.businessId, query);
  }

  // ---------------------------------------------------------------- entry screen: linked SO

  @Get('import/orders')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: '"LINKED SO REF" picker: posted sales orders not yet converted or invoiced (?customer_master_id=, ?location_master_id=, ?search=)' })
  importableOrders(@CurrentUser() user: BusinessAuthUser, @Query() query: ImportableOrdersQueryDto) {
    return this.documents.importableOrders(user.businessId, query);
  }

  @Post('from-order/:orderId')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'New PI from a sales order: draft proforma with its customer, lines and prices, linked to it (advances shared with the order)' })
  fromOrder(@CurrentUser() user: BusinessAuthUser, @Param('orderId', ParseUUIDPipe) orderId: string, @Body() dto: CreateProformaFromOrderDto) {
    return this.documents.createFromOrder(user, orderId, dto.advance_request_pct);
  }

  // ---------------------------------------------------------------- entry screen

  @Get('context')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'New Proforma Invoice (F2): PI number (preview), date, default due date, pricing rules, app-shell header' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaContextQueryDto) {
    return this.documents.entryContext(user, query);
  }

  @Post('preview')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Proforma summary (saves nothing): priced lines (tier rate when no rate sent), taxable, CGST/SGST or IGST, freight & packing (other_charges), total, GST by rate, advance asked' })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesProformaRegisterDto) {
    return this.documents.preview(user, dto);
  }

  // ---------------------------------------------------------------- register screen

  @Get()
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Proforma Invoice Register: customer + GSTIN, due date, linked SO, total, advance paid / balance, status (awaiting advance, advance paid, converted, …), overdue' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaRegisterQueryDto) {
    return this.documents.register(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Register tiles: PIs and value with change vs previous period, advance paid / awaiting / cancelled, converted to tax invoice vs pending conversion' })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaRegisterFilterDto) {
    return this.documents.summary(user.businessId, query);
  }

  @Get('export')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Export Excel: the filtered register as CSV (UTF-8, opens in Excel), up to 10,000 rows' })
  export(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaRegisterQueryDto): Promise<StreamableFile> {
    return this.documents.exportCsv(user.businessId, query);
  }

  @Get('register-print')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Print Register: business header, filtered rows (up to 2,000) and totals' })
  registerPrint(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaRegisterQueryDto) {
    return this.documents.registerPrint(user.businessId, query);
  }

  // ---------------------------------------------------------------- document

  @Get(':id/print')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Proforma print / PDF payload: seller, lines, GST by rate, advances, advance asked, bank details and UPI QR (upi://pay for the amount due)' })
  print(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.print(user.businessId, id);
  }

  @Get(':id/invoice-draft')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Convert to Invoice: POST /sales-registers body for this proforma (its prices, schemes off); advances adjust automatically' })
  invoiceDraft(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.invoiceDraft(user.businessId, id);
  }

  @Get(':id/advances')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Advance receipts (the linked order’s when made from one) with received / adjusted / refunded / balance' })
  advances(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.listAdvances(user.businessId, id);
  }

  @Post(':id/advances')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Record an advance ADV/<FY>/<n> against the proforma (held by its sales order when made from one); counted in the counter shift' })
  recordAdvance(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SalesOrderAdvanceDto) {
    return this.documents.recordAdvance(user, id, dto);
  }

  @Post(':id/advances/:advanceId/refund')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Refund the unadjusted balance of an advance receipt (paid out of the counter shift)' })
  refundAdvance(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('advanceId', ParseUUIDPipe) advanceId: string,
    @Body() dto: RefundSalesOrderAdvanceDto,
  ) {
    return this.documents.refundAdvance(user, id, advanceId, dto);
  }

  @Post(':id/send-whatsapp')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: '"Save & Send PI": posted proforma summary with advance asked, due date, bank details and UPI to the customer on WhatsApp; logged' })
  sendWhatsApp(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendSalesProformaWhatsAppDto) {
    return this.documents.sendWhatsApp(user, id, dto);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Proforma with lines, status, linked SO / quotation, conversion, advances and GST by rate' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Create a proforma invoice (draft; post: true to post); due date defaults to +7 days' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesProformaRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Replace a draft' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveSalesProformaRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Post (no stock effect)' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/convert')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Convert the posted proforma into a draft delivery challan (bill it with invoice-draft + POST /sales-registers)' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertSalesProformaRegisterDto) {
    return this.documents.convert(user, id, dto.to);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Cancel (not while converted / billed, or while its own advance money is unrefunded)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
