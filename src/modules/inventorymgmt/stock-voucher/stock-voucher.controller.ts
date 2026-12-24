import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateStockVoucherDto, StockVoucherQueryDto } from './stock-voucher.dto';
import { StockVoucherService } from './stock-voucher.service';

@ApiTags('Inventory · Stock vouchers')
@Controller('stock-vouchers')
export class StockVoucherController {
  constructor(private readonly vouchers: StockVoucherService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Consumption / wastage / theft / material issue & receipt vouchers (?voucher_type=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: StockVoucherQueryDto) {
    return this.vouchers.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get a stock voucher with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.voucher.manage')
  @ApiOperation({ summary: 'Record a voucher (posted unless post: false) (SRD 5.25-5.28)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateStockVoucherDto) {
    return this.vouchers.create(user, dto);
  }

  @Post(':id/post')
  @RequirePermission('inventorymgmt.voucher.manage')
  @ApiOperation({ summary: 'Post a stock voucher (moves stock)' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.vouchers.post(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('inventorymgmt.voucher.manage')
  @ApiOperation({ summary: 'Cancel a stock voucher (reverses stock if posted)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.vouchers.cancel(user, id, dto);
  }
}
