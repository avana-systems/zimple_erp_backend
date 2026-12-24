import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { ProductionQueryDto, SaveBomDto, SaveProductionVoucherDto } from './production-voucher.dto';
import { ProductionVoucherService } from './production-voucher.service';

@ApiTags('Inventory · Production')
@Controller()
export class ProductionVoucherController {
  constructor(private readonly production: ProductionVoucherService) {}

  @Get('item-boms')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiQuery({ name: 'finished_item_master_id', required: false })
  @ApiOperation({ summary: 'List bills of materials' })
  listBoms(@CurrentUser() user: BusinessAuthUser, @Query('finished_item_master_id') finishedItemId?: string) {
    return this.production.listBoms(user.businessId, finishedItemId);
  }

  @Get('item-boms/:id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get a bill of materials with its components' })
  getBom(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.production.getBom(user.businessId, id);
  }

  @Post('item-boms')
  @RequirePermission('inventorymgmt.production.manage')
  @ApiOperation({ summary: 'Bill of materials for a finished item' })
  createBom(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveBomDto) {
    return this.production.saveBom(user, null, dto);
  }

  @Put('item-boms/:id')
  @RequirePermission('inventorymgmt.production.manage')
  @ApiOperation({ summary: 'Replace a bill of materials (output item, yield, components)' })
  updateBom(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveBomDto) {
    return this.production.saveBom(user, id, dto);
  }

  @Get('production-vouchers')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List production vouchers' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductionQueryDto) {
    return this.production.list(user.businessId, query);
  }

  @Get('production-vouchers/:id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get a production voucher with consumed and produced lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.production.getDetail(user.businessId, id);
  }

  @Post('production-vouchers')
  @RequirePermission('inventorymgmt.production.manage')
  @ApiOperation({ summary: 'Production voucher (SRD 5.24): components from the BOM or listed; post: true to post' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveProductionVoucherDto) {
    return this.production.create(user, dto);
  }

  @Post('production-vouchers/:id/post')
  @RequirePermission('inventorymgmt.production.manage')
  @ApiOperation({ summary: 'Consume components and receive the finished lot at consumed cost + extra cost' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.production.post(user, id);
  }

  @Post('production-vouchers/:id/cancel')
  @RequirePermission('inventorymgmt.production.manage')
  @ApiOperation({ summary: 'Cancel a production voucher (reverses its stock movements)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.production.cancel(user, id, dto);
  }
}
