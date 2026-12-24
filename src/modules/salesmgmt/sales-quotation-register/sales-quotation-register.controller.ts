import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PosService } from '../sales-register/pos.service';
import { PosScanQueryDto, ProductSearchQueryDto, QuickPickQueryDto } from '../sales-register/sales-register.dto';
import { SalesRegisterService } from '../sales-register/sales-register.service';
import {
  ConvertSalesQuotationRegisterDto,
  QuotationContextQueryDto,
  QuotationRegisterFilterDto,
  QuotationRegisterQueryDto,
  RenewSalesQuotationRegisterDto,
  SaveSalesQuotationRegisterDto,
  SendSalesQuotationWhatsAppDto,
} from './sales-quotation-register.dto';
import { SalesQuotationRegisterService } from './sales-quotation-register.service';

@ApiTags('Sales · Quotations')
@Controller('sales-quotations')
export class SalesQuotationRegisterController {
  constructor(
    private readonly documents: SalesQuotationRegisterService,
    private readonly pos: PosService,
    private readonly bills: SalesRegisterService,
  ) {}

  // ---------------------------------------------------------------- entry screen

  @Get('context')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'New quotation header: next number (preview), date, default valid until (validity days), default terms, discount limits' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: QuotationContextQueryDto) {
    return this.documents.entryContext(user.businessId, query);
  }

  @Post('preview')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Quotation Summary (saves nothing): priced lines with HSN / unit, subtotal, item + additional discount, taxable, GST by rate, round off, grand total' })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesQuotationRegisterDto) {
    return this.documents.preview(user, dto);
  }

  @Get('items/search')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Search Brand, Item Name, HSN… (same as POS product search): on hand, lots, prices at the location' })
  itemSearch(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductSearchQueryDto) {
    return this.bills.productSearch(user.businessId, query);
  }

  @Get('items/scan')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Scan Barcode or SKU (F2): item, price, GST, stock (same as POS scan)' })
  itemScan(@CurrentUser() user: BusinessAuthUser, @Query() query: PosScanQueryDto) {
    return this.pos.scan(user, query);
  }

  @Get('items/quick-picks')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Fast Pick / Popular Items by tab (quick-pick group): price, unit, on hand' })
  quickPicks(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickPickQueryDto) {
    return this.pos.quickPicks(user.businessId, query);
  }

  // ---------------------------------------------------------------- register screen

  @Get()
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Quotation register: GSTIN / phone, valid until, items / qty, salesperson, derived status (open, expiring soon, expired, converted, renewed)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: QuotationRegisterQueryDto) {
    return this.documents.register(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Register tiles: quotes issued and quoted value with change vs previous period, converted %, expiring soon, open pipeline' })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: QuotationRegisterFilterDto) {
    return this.documents.summary(user.businessId, query);
  }

  @Get('export')
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Export Excel: the filtered register as CSV (UTF-8, opens in Excel), up to 10,000 rows' })
  export(@CurrentUser() user: BusinessAuthUser, @Query() query: QuotationRegisterQueryDto): Promise<StreamableFile> {
    return this.documents.exportCsv(user.businessId, query);
  }

  @Get('register-print')
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Print Register: business header, filtered rows (up to 2,000) and totals' })
  registerPrint(@CurrentUser() user: BusinessAuthUser, @Query() query: QuotationRegisterQueryDto) {
    return this.documents.registerPrint(user.businessId, query);
  }

  @Get(':id/print')
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Quotation print payload: seller, lines, GST summary by rate' })
  print(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.print(user.businessId, id);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Get a quotation with lines, customer contact, salesperson, GST by rate and lifecycle status' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Create a quotation (draft; post: true to post)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesQuotationRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Replace a draft' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveSalesQuotationRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Post (no stock effect)' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/convert')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Convert the posted document into a draft of the next document: [sales_order, sales_proforma]' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertSalesQuotationRegisterDto) {
    return this.documents.convert(user, id, dto.to);
  }

  @Post(':id/send-whatsapp')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Send WhatsApp: posted quotation summary to the customer (WhatsApp number, then phone, or `to`); logged in the customer message log' })
  sendWhatsApp(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendSalesQuotationWhatsAppDto) {
    return this.documents.sendWhatsApp(user, id, dto);
  }

  @Post(':id/renew')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Renew Quote: new quotation dated today with the same customer and lines (quoted rates unless reprice); old one marked renewed' })
  renew(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenewSalesQuotationRegisterDto) {
    return this.documents.renew(user, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Cancel (not allowed while converted / billed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
