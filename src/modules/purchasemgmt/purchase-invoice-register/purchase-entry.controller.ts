import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import {
  BatchCheckQueryDto,
  FrequentSuppliersQueryDto,
  ImportLinesQueryDto,
  PurchaseEntryContextQueryDto,
  PurchaseItemSearchQueryDto,
  PurchaseScanQueryDto,
  QuickCategoriesQueryDto,
} from './purchase-entry.dto';
import { PurchaseEntryService } from './purchase-entry.service';

/** Lookups of the Purchase Invoice entry screen. Saving, preview and posting are on /purchase-invoices. */
@ApiTags('Purchase · Invoice entry')
@Controller('purchase-entry')
export class PurchaseEntryController {
  constructor(private readonly entry: PurchaseEntryService) {}

  @Get('context')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({
    summary:
      'Screen bootstrap: location, FY + quarter, next bill no (draft, not reserved), GST registration / e-invoice / e-way flags, GSP status, purchaser + role, counter + open shift, held / draft / ITC-pending badges, can_post',
  })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseEntryContextQueryDto) {
    return this.entry.context(user, query);
  }

  @Get('suppliers/frequent')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Pick from frequent catalog": suppliers with the most posted bills recently (?location_master_id=, ?days=90, ?limit=8)' })
  frequentSuppliers(@CurrentUser() user: BusinessAuthUser, @Query() query: FrequentSuppliersQueryDto) {
    return this.entry.frequentSuppliers(user.businessId, query);
  }

  @Get('suppliers/:supplierId/panel')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'Supplier card: vendor code, GSTIN, address, tier, payment terms, ledger balance, credit limit use, outstanding / overdue, advances, last bill' })
  supplierPanel(@CurrentUser() user: BusinessAuthUser, @Param('supplierId', ParseUUIDPipe) supplierId: string) {
    return this.entry.supplierPanel(user.businessId, supplierId);
  }

  @Get('items')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Search Item Name, Brand, HSN…": purchase rows with HSN, GST, unit, stock and the supplier\'s last rate / discount / MRP' })
  searchItems(@CurrentUser() user: BusinessAuthUser, @Query() query: PurchaseItemSearchQueryDto) {
    return this.entry.searchItems(user.businessId, query);
  }

  @Get('items/scan/:code')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Scan Barcode, EAN, or SKU (F2)": lot barcode, item barcode or SKU → purchase row (+ lot when a lot barcode was scanned)' })
  scan(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string, @Query() query: PurchaseScanQueryDto) {
    return this.entry.scan(user.businessId, code, query);
  }

  @Get('batch-check')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Batch verified": date rules, batch / expiry required, short-dated stock, same batch on file with another expiry / MRP (+ its lots and stock)' })
  batchCheck(@CurrentUser() user: BusinessAuthUser, @Query() query: BatchCheckQueryDto) {
    return this.entry.batchCheck(user.businessId, query);
  }

  @Get('categories')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Rapid Inward Templates & Categories": category chips with SKU count, GST rates, common HSN and the supplier\'s SKU count' })
  categories(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickCategoriesQueryDto) {
    return this.entry.quickCategories(user.businessId, query);
  }

  @Get('suppliers/:supplierId/import-sources')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: '"Import PO / GRN": posted GRNs not yet billed and posted POs with quantity left to bill' })
  importSources(@CurrentUser() user: BusinessAuthUser, @Param('supplierId', ParseUUIDPipe) supplierId: string) {
    return this.entry.importSources(user.businessId, supplierId);
  }

  @Get('import-lines')
  @RequirePermission('purchasemgmt.invoice.view')
  @ApiOperation({ summary: 'Invoice lines from a GRN (?purchase_challan_register_id=) or the unbilled part of a PO (?purchase_order_register_id=)' })
  importLines(@CurrentUser() user: BusinessAuthUser, @Query() query: ImportLinesQueryDto) {
    return this.entry.importLines(user.businessId, query);
  }
}
