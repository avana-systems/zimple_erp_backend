import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CompareQuotationsQueryDto, CreateSupplierQuotationDto, SelectQuotationDto, SupplierQuotationQueryDto } from './supplier-quotation-register.dto';
import { SupplierQuotationRegisterService } from './supplier-quotation-register.service';

@ApiTags('Purchase · Supplier quotations')
@Controller('supplier-quotations')
export class SupplierQuotationRegisterController {
  constructor(private readonly quotations: SupplierQuotationRegisterService) {}

  @Get()
  @RequirePermission('purchasemgmt.quotation.view')
  @ApiOperation({ summary: 'List supplier quotations' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SupplierQuotationQueryDto) {
    return this.quotations.list(user.businessId, query);
  }

  @Get('compare')
  @RequirePermission('purchasemgmt.quotation.view')
  @ApiOperation({ summary: 'Supplier quotation comparison per item, cheapest landed rate first (SRD 4.14)' })
  compare(@CurrentUser() user: BusinessAuthUser, @Query() query: CompareQuotationsQueryDto) {
    return this.quotations.compare(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.quotation.view')
  @ApiOperation({ summary: 'Get a supplier quotation with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.quotation.manage')
  @ApiOperation({ summary: 'Record a supplier quotation' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSupplierQuotationDto) {
    return this.quotations.create(user, dto);
  }

  @Post(':id/select')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Accept the quotation: creates a draft purchase order with the chosen lines' })
  select(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SelectQuotationDto) {
    return this.quotations.select(user, id, dto);
  }

  @Post(':id/reject')
  @RequirePermission('purchasemgmt.quotation.manage')
  @ApiOperation({ summary: 'Reject a supplier quotation' })
  reject(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.quotations.reject(user, id);
  }
}
