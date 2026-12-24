import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { DispatchTransferDto, ReceiveTransferDto, SaveStockTransferDto, StockTransferQueryDto } from './stock-transfer-register.dto';
import { StockTransferRegisterService } from './stock-transfer-register.service';

@ApiTags('Inventory · Stock transfers')
@Controller('stock-transfers')
export class StockTransferRegisterController {
  constructor(private readonly transfers: StockTransferRegisterService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Stock transfer register (SRD 5.20)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: StockTransferQueryDto) {
    return this.transfers.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get a stock transfer with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.transfers.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.transfer.manage')
  @ApiOperation({ summary: 'Create a transfer (draft) (SRD 5.19)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveStockTransferDto) {
    return this.transfers.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('inventorymgmt.transfer.manage')
  @ApiOperation({ summary: 'Replace a draft stock transfer' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveStockTransferDto) {
    return this.transfers.replace(user, id, dto);
  }

  @Post(':id/dispatch')
  @RequirePermission('inventorymgmt.transfer.manage')
  @ApiOperation({ summary: 'Dispatch: lots picked, stock leaves the source (in transit)' })
  dispatch(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DispatchTransferDto) {
    return this.transfers.dispatch(user, id, dto);
  }

  @Post(':id/receive')
  @RequirePermission('inventorymgmt.transfer.manage')
  @ApiOperation({ summary: 'Receive at the destination; short quantities are recorded (SRD 5.21)' })
  receive(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReceiveTransferDto) {
    return this.transfers.receive(user, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('inventorymgmt.transfer.manage')
  @ApiOperation({ summary: 'Cancel a draft or dispatched transfer (stock returns to the source)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.transfers.cancel(user, id, dto);
  }
}
