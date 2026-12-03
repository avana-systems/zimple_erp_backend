import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { AddItemBarcodeDto, CreateItemMasterDto, CreateVariantsDto, ItemMasterQueryDto, UpdateItemMasterDto } from './item-master.dto';
import { ItemMasterService } from './item-master.service';

/** Product / Item Master. */
@ApiTags('Inventory · Items')
@Controller('item-masters')
export class ItemMasterController {
  constructor(private readonly items: ItemMasterService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Items, paginated (?search=, ?item_category_id=, ?item_brand_id=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemMasterQueryDto) {
    return this.items.list(user.businessId, query);
  }

  @Get('lookup/:code')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Resolve a scanned code: child barcode (lot), manufacturer barcode or product code' })
  lookup(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string) {
    return this.items.lookup(user.businessId, code);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'An item with its barcodes and ingredients' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.items.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create an item with barcodes and ingredients' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemMasterDto) {
    return this.items.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Edit, re-classify or deactivate an item' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemMasterDto) {
    return this.items.update(user, id, dto);
  }

  @Get(':id/structure')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Hybrid mother with variants, or club master with members, with stock (SRD 5.04 / 5.06)' })
  structure(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.items.structure(user.businessId, id);
  }

  @Post(':id/variants')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Advanced hybrid product: add variants (children) to a mother product (SRD 5.03)' })
  createVariants(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateVariantsDto) {
    return this.items.createVariants(user, id, dto);
  }

  @Post(':id/barcodes')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Add a manufacturer / alternate barcode (unique in the business)' })
  addBarcode(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddItemBarcodeDto) {
    return this.items.addBarcode(user, id, dto);
  }

  @Delete(':id/barcodes/:barcodeId')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Remove a barcode' })
  removeBarcode(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('barcodeId', ParseUUIDPipe) barcodeId: string,
  ) {
    return this.items.removeBarcode(user, id, barcodeId);
  }
}
