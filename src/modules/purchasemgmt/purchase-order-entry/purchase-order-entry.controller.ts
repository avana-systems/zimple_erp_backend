import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { FrequentSuppliersQueryDto, PurchaseItemSearchQueryDto, PurchaseScanQueryDto, QuickCategoriesQueryDto } from '../purchase-invoice-register/purchase-entry.dto';
import { PurchaseEntryService } from '../purchase-invoice-register/purchase-entry.service';
import { PurchaseOrderContextQueryDto, ReorderLinesQueryDto } from './purchase-order-entry.dto';
import { PurchaseOrderEntryService } from './purchase-order-entry.service';

/** Lookups of the New Purchase Order screen. Saving, preview and issuing are on /purchase-orders. */
@ApiTags('Purchase · Order entry')
@Controller('purchase-order-entry')
export class PurchaseOrderEntryController {
  constructor(
    private readonly order: PurchaseOrderEntryService,
    private readonly entry: PurchaseEntryService,
  ) {}

  @Get('context')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Screen bootstrap: location + GSTIN, FY + quarter, GSTN active, GSP sync, user + role, next PO no (draft), draft / pending-approval / open / overdue badges, can_post' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseOrderContextQueryDto) {
    return this.order.context(user, query);
  }

  @Get('suppliers/frequent')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Vendor picker: suppliers billed most often recently (?location_master_id=, ?days=90, ?limit=8), with payment terms' })
  frequentSuppliers(@CurrentUser() user: BusinessAuthUser, @Query() query: FrequentSuppliersQueryDto) {
    return this.entry.frequentSuppliers(user.businessId, query);
  }

  @Get('suppliers/:supplierId/panel')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Supplier card: GSTIN, address, tier, payment terms (Net N Days), ledger, credit use, outstanding, open orders, last order' })
  supplierPanel(@CurrentUser() user: BusinessAuthUser, @Param('supplierId', ParseUUIDPipe) supplierId: string) {
    return this.order.supplierPanel(user.businessId, supplierId);
  }

  @Get('items')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: '"Search Item Name, Brand, HSN…" (ALT+S): HSN, GST, unit, MRP, sale rate, stock + reorder status (Low), current tiers, supplier\'s last rate' })
  searchItems(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseItemSearchQueryDto) {
    return this.entry.searchItems(user.businessId, query);
  }

  @Get('items/scan/:code')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: '"Scan / Search Item": item barcode, lot barcode or SKU → order grid row' })
  scan(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string, @Query() query: PurchaseScanQueryDto) {
    return this.entry.scan(user.businessId, code, query);
  }

  @Get('categories')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Category chips with SKU count, GST rates, common HSN and the supplier\'s SKU count' })
  categories(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickCategoriesQueryDto) {
    return this.entry.quickCategories(user.businessId, query);
  }

  @Get('reorder-lines')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: '"Load Reorder Items": items at / below reorder minimum as ready order lines (suggested qty, last rate, MRP, GST, tiers) + suggested expected date' })
  reorderLines(@CurrentUser() user: BusinessAuthUser, @Query() query: ReorderLinesQueryDto) {
    return this.order.reorderLines(user, query);
  }
}
