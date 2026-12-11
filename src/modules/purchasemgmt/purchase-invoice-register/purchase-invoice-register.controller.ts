import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PurchaseDocumentQueryDto } from '../purchase-document/purchase-document.dto';
import {
  PreviewPurchaseInvoiceQueryDto,
  PreviewPurchaseInvoiceRegisterDto,
  SavePurchaseInvoiceRegisterDto,
  ThreeWayMatchQueryDto,
  UpdateItcStatusDto,
} from './purchase-invoice-register.dto';
import { PurchaseInvoiceRegisterService } from './purchase-invoice-register.service';
import { PurchaseMatchService } from './purchase-match.service';

@ApiTags('Purchase · Invoices')
@Controller('purchase-invoices')
export class PurchaseInvoiceRegisterController {
  constructor(
    private readonly documents: PurchaseInvoiceRegisterService,
    private readonly match: PurchaseMatchService,
  ) {}

  @Get()
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'Purchase invoices (?location_master_id=, ?account_master_id=, ?status=, ?from=, ?to=, ?search=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseDocumentQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Post('preview')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({
    summary:
      'Live "Settlement & Terms" without saving: GST per line, subtotal, discounts, CGST/SGST/IGST, round off, net payable, tax slabs, billed / free units, due date, 3-way match and warnings (duplicate bill, credit limit, advances)',
  })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: PreviewPurchaseInvoiceRegisterDto, @Query() query: PreviewPurchaseInvoiceQueryDto) {
    return this.documents.previewInvoice(user, dto, query.purchase_invoice_register_id);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'A purchase invoice with its lines, settlement summary (tax slabs, units), 3-way match and paid / outstanding' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Save a draft purchase invoice (post: true to post at once)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SavePurchaseInvoiceRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Replace a draft (header and all lines)' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SavePurchaseInvoiceRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Post the draft; moves stock per the posting rules' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Cancel; stock moved by this document is reversed' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }

  @Get(':id/three-way-match')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'Invoice vs PO vs GRN by item: quantities, rates, value variance and match % (?tolerance_pct=, default 2)' })
  threeWayMatch(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() query: ThreeWayMatchQueryDto) {
    return this.match.threeWayForInvoice(user.businessId, id, query.tolerance_pct);
  }

  @Post(':id/itc-check')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'GSTR-2B ITC match of a posted bill through the GST Suvidha Provider (configured: false when none is connected)' })
  itcCheck(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.match.checkItc(user, id);
  }

  @Put(':id/itc-status')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Set the GSTR-2B ITC status by hand (manual reconciliation)' })
  itcStatus(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItcStatusDto) {
    return this.match.setItcStatus(user, id, dto.itc_status, dto.itc_remarks);
  }
}
