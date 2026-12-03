import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { ConvertSalesQuotationRegisterDto, SaveSalesQuotationRegisterDto } from './sales-quotation-register.dto';
import { SalesQuotationRegisterService } from './sales-quotation-register.service';

@ApiTags('Sales · Quotations')
@Controller('sales-quotations')
export class SalesQuotationRegisterController {
  constructor(private readonly documents: SalesQuotationRegisterService) {}

  @Get()
  @RequirePermission('salesmgmt.quotation.view')
  @ApiOperation({ summary: 'Quotation register' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesRegisterQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.quotation.view')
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

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.quotation.manage')
  @ApiOperation({ summary: 'Cancel (not allowed while converted / billed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
