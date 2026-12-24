import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { ConvertSalesProformaRegisterDto, SaveSalesProformaRegisterDto } from './sales-proforma-register.dto';
import { SalesProformaRegisterService } from './sales-proforma-register.service';

@ApiTags('Sales · Proforma invoices')
@Controller('sales-proformas')
export class SalesProformaRegisterController {
  constructor(private readonly documents: SalesProformaRegisterService) {}

  @Get()
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Proforma invoice register' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesRegisterQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.proforma.view')
  @ApiOperation({ summary: 'Get a proforma invoice with lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Create a proforma invoice (draft; post: true to post)' })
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
  @ApiOperation({ summary: 'Convert the posted document into a draft of the next document: [sales_delivery_challan]' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertSalesProformaRegisterDto) {
    return this.documents.convert(user, id, dto.to);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.proforma.manage')
  @ApiOperation({ summary: 'Cancel (not allowed while converted / billed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
