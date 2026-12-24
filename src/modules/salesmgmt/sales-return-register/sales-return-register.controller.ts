import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PosService } from '../sales-register/pos.service';
import { PosScanQueryDto, ProductSearchQueryDto } from '../sales-register/sales-register.dto';
import { SalesRegisterService } from '../sales-register/sales-register.service';
import { CreateSalesReturnDto, ReturnContextQueryDto, ReturnInvoiceLookupQueryDto, SalesReturnQueryDto } from './sales-return-register.dto';
import { SalesReturnRegisterService } from './sales-return-register.service';

@ApiTags('Sales · Returns & refunds')
@Controller()
export class SalesReturnRegisterController {
  constructor(
    private readonly returns: SalesReturnRegisterService,
    private readonly pos: PosService,
    private readonly bills: SalesRegisterService,
  ) {}

  // ---------------------------------------------------------------- return / credit note entry screen

  @Get('sales-returns/context')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Return Details: next return / credit note no (preview), date, return reasons, refund methods, bank / UPI modes, credit note validity + expiry' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: ReturnContextQueryDto) {
    return this.returns.entryContext(user.businessId, query);
  }

  @Get('sales-returns/invoice-lookup')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Fetch Invoice: bill, customer, GSTIN, place of supply, lines with HSN / batch and sold / returned / returnable qty, GST credit-note time limit' })
  invoiceLookup(@CurrentUser() user: BusinessAuthUser, @Query() query: ReturnInvoiceLookupQueryDto) {
    return this.returns.invoiceLookup(user.businessId, query);
  }

  @Post('sales-returns/preview')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Live totals (saves nothing): gross return value, GST reversal, round off, net credit, settlement (bill credit, refund, Khata bills, credit note expiry)' })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesReturnDto) {
    return this.returns.preview(user, dto);
  }

  @Get('sales-returns/items/scan')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Cash return: scan barcode / SKU (F2) → item, lots, price, GST (same as POS scan)' })
  itemScan(@CurrentUser() user: BusinessAuthUser, @Query() query: PosScanQueryDto) {
    return this.pos.scan(user, query);
  }

  @Get('sales-returns/items/search')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Cash return: search brand, item name, HSN… with lots (same as POS product search)' })
  itemSearch(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductSearchQueryDto) {
    return this.bills.productSearch(user.businessId, query);
  }

  @Get('sales-returns/:id/print')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Print Credit Note: seller, buyer, original invoice, lines with HSN / batch, GST by rate, settlement' })
  print(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.returns.print(user.businessId, id);
  }

  // ---------------------------------------------------------------- registers

  @Get('sales-returns')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Sales return register (SRD 3.05)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesReturnQueryDto) {
    return this.returns.list(user.businessId, query);
  }

  @Get('sales-refunds')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Refund register: cash / bank / original-mode refunds and credit notes issued (SRD 3.06)' })
  refunds(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesReturnQueryDto) {
    return this.returns.refunds(user.businessId, query);
  }

  @Get('sales-returns/:id')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Get a sales return with lines and refunds' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.returns.getDetail(user.businessId, id);
  }

  @Post('sales-returns')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Issue Credit Note (SRD 3.04): restock or quarantine, settle by cash / original mode / bank-UPI / credit note / Khata adjustment' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesReturnDto) {
    return this.returns.create(user, dto);
  }

  @Post('sales-returns/:id/cancel')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Cancel a return (its credit note must be unredeemed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.returns.cancel(user, id, dto);
  }
}
