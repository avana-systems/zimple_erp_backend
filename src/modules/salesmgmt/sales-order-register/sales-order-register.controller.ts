import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { ConvertSalesOrderRegisterDto, SaveSalesOrderRegisterDto } from './sales-order-register.dto';
import { SalesOrderRegisterService } from './sales-order-register.service';

@ApiTags('Sales · Orders')
@Controller('sales-orders')
export class SalesOrderRegisterController {
  constructor(private readonly documents: SalesOrderRegisterService) {}

  @Get()
  @RequirePermission('salesmgmt.order.view')
  @ApiOperation({ summary: 'Sales order register' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesRegisterQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.order.view')
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Create a sales order (draft; post: true to post)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesOrderRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Replace a draft' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveSalesOrderRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Post (reserves stock)' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/convert')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Convert the posted document into a draft of the next document: [sales_proforma, sales_delivery_challan]' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertSalesOrderRegisterDto) {
    return this.documents.convert(user, id, dto.to);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.order.manage')
  @ApiOperation({ summary: 'Cancel (not allowed while converted / billed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
