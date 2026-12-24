import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { SalesRegisterQueryDto } from '../sales-document/sales-document.dto';
import { SaveSalesDeliveryChallanRegisterDto } from './sales-delivery-challan-register.dto';
import { SalesDeliveryChallanRegisterService } from './sales-delivery-challan-register.service';

@ApiTags('Sales · Delivery challans')
@Controller('sales-delivery-challans')
export class SalesDeliveryChallanRegisterController {
  constructor(private readonly documents: SalesDeliveryChallanRegisterService) {}

  @Get()
  @RequirePermission('salesmgmt.challan.view')
  @ApiOperation({ summary: 'Delivery challan register' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesRegisterQueryDto) {
    return this.documents.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.challan.view')
  @ApiOperation({ summary: 'Get a delivery challan with lines (HSN, unit, lots)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.challan.manage')
  @ApiOperation({ summary: 'Create a delivery challan (draft; post: true to post)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveSalesDeliveryChallanRegisterDto) {
    return this.documents.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('salesmgmt.challan.manage')
  @ApiOperation({ summary: 'Replace a draft' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveSalesDeliveryChallanRegisterDto) {
    return this.documents.replace(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('salesmgmt.challan.manage')
  @ApiOperation({ summary: 'Post (picks lots and moves stock out)' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.post(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('salesmgmt.challan.manage')
  @ApiOperation({ summary: 'Cancel (not allowed while converted / billed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.documents.cancel(user, id, dto);
  }
}
