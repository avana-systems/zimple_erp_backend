import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { RefundSalesOrderAdvanceDto, SalesOrderAdvanceDto } from '../sales-order-register/sales-order-register.dto';
import {
  ConvertSalesProformaRegisterDto,
  ProformaContextQueryDto,
  ProformaRegisterFilterDto,
  ProformaRegisterQueryDto,
  SaveSalesProformaRegisterDto,
} from './sales-proforma-register.dto';
import { SalesProformaRegisterService } from './sales-proforma-register.service';

@ApiTags('Sales · Proforma invoices')
@Controller('sales-proformas')
export class SalesProformaRegisterController {
  constructor(private readonly documents: SalesProformaRegisterService) {}

  // ---------------------------------------------------------------- entry screen

  @Get('context')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'New Proforma Invoice (F2): PI number (preview), date, default due date, pricing rules, app-shell header' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: ProformaContextQueryDto) {
    return this.documents.entryContext(user, query);
  }

  @Post('preview')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Proforma summary (saves nothing): priced lines, totals, GST by rate' })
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
  @ApiOperation({ summary: 'Proforma print payload: seller, lines, GST by rate, advances' })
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
