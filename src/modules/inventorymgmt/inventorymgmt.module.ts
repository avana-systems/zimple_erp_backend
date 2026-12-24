import { Module } from '@nestjs/common';
import { BarcodeLabelTemplateModule } from './barcode-label-template/barcode-label-template.module';
import { BinLocationModule } from './bin-location/bin-location.module';
import { CompanyModule } from './company/company.module';
import { ItemBinAssignmentModule } from './item-bin-assignment/item-bin-assignment.module';
import { ItemBrandModule } from './item-brand/item-brand.module';
import { ItemBulkModule } from './item-bulk/item-bulk.module';
import { ItemCategoryModule } from './item-category/item-category.module';
import { ItemClubModule } from './item-club/item-club.module';
import { ItemDraftModule } from './item-draft/item-draft.module';
import { ItemGroupModule } from './item-group/item-group.module';
import { ItemHsnModule } from './item-hsn/item-hsn.module';
import { ItemIngredientsMasterModule } from './item-ingredients-master/item-ingredients-master.module';
import { ItemMasterModule } from './item-master/item-master.module';
import { ItemPriceTierModule } from './item-price-tier/item-price-tier.module';
import { ItemReorderLevelModule } from './item-reorder-level/item-reorder-level.module';
import { ItemSerialModule } from './item-serial/item-serial.module';
import { ItemSubGroupModule } from './item-sub-group/item-sub-group.module';
import { ItemTaxMasterModule } from './item-tax-master/item-tax-master.module';
import { ItemTypeModule } from './item-type/item-type.module';
import { ItemUnitModule } from './item-unit/item-unit.module';
import { OpeningStockModule } from './opening-stock/opening-stock.module';
import { PhysicalStockTakingModule } from './physical-stock-taking/physical-stock-taking.module';
import { PriceTagsPrintingModule } from './price-tags-printing/price-tags-printing.module';
import { ProductPoolModule } from './product-pool/product-pool.module';
import { ProductionVoucherModule } from './production-voucher/production-voucher.module';
import { StockManipulationModule } from './stock-manipulation/stock-manipulation.module';
import { StockManipulationTypeModule } from './stock-manipulation-type/stock-manipulation-type.module';
import { StockQuarantineModule } from './stock-quarantine/stock-quarantine.module';
import { StockRegisterModule } from './stock-register/stock-register.module';
import { StockReservationModule } from './stock-reservation/stock-reservation.module';
import { StockTransferRegisterModule } from './stock-transfer-register/stock-transfer-register.module';
import { StockVoucherModule } from './stock-voucher/stock-voucher.module';
import { InventoryDefaultsSeeder } from './inventory-defaults.seeder';

/**
 * Client module `inventorymgmt`: item masters, products (hybrid / club / bulk / pool), lots, stock register and ledger,
 * opening stock, adjustments, counts, transfers, production, vouchers, quarantine, reservations, serials, bins,
 * labels, valuation and consignment.
 */
@Module({
  imports: [
    BarcodeLabelTemplateModule,
    BinLocationModule,
    CompanyModule,
    ItemBinAssignmentModule,
    ItemBrandModule,
    ItemBulkModule,
    ItemCategoryModule,
    ItemClubModule,
    ItemDraftModule,
    ItemGroupModule,
    ItemHsnModule,
    ItemIngredientsMasterModule,
    ItemMasterModule,
    ItemPriceTierModule,
    ItemReorderLevelModule,
    ItemSerialModule,
    ItemSubGroupModule,
    ItemTaxMasterModule,
    ItemTypeModule,
    ItemUnitModule,
    OpeningStockModule,
    PhysicalStockTakingModule,
    PriceTagsPrintingModule,
    ProductPoolModule,
    ProductionVoucherModule,
    StockManipulationModule,
    StockManipulationTypeModule,
    StockQuarantineModule,
    StockRegisterModule,
    StockReservationModule,
    StockTransferRegisterModule,
    StockVoucherModule,
  ],
  providers: [InventoryDefaultsSeeder],
  exports: [ItemMasterModule, StockRegisterModule],
})
export class InventorymgmtModule {}
