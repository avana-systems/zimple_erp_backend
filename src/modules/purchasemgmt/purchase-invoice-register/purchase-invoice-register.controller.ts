import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { PurchaseDocumentQueryDto } from '../purchase-document/purchase-document.dto';
import { SavePurchaseInvoiceRegisterDto } from './purchase-invoice-register.dto';
import { PurchaseInvoiceRegisterService } from './purchase-invoice-register.service';

@ApiTags('Purchase · Invoices')
@Controller('purchase-invoices')
export class PurchaseInvoiceRegisterController {
  constructor(private readonly documents: PurchaseInvoiceRegisterService) {}

  @Get()
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'Purchase invoices (?location_master_id=, ?account_master_id=, ?status=, ?from=, ?to=, ?search=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseDocumentQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'A purchase invoice with its lines' })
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
}
