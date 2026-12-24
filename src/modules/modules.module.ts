import { Module } from '@nestjs/common';
import { AccountsModule } from './accounts/accounts.module';
import { AppShellModule } from './app-shell/app-shell.module';
import { CustomermgmtModule } from './customermgmt/customermgmt.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EinvoiceModule } from './einvoice/einvoice.module';
import { ExternalLookupModule } from './external-lookup/external-lookup.module';
import { InventorymgmtModule } from './inventorymgmt/inventorymgmt.module';
import { LookupModule } from './lookup/lookup.module';
import { MainModule } from './main/main.module';
import { MastercreationsModule } from './mastercreations/mastercreations.module';
import { NotificationModule } from './notification/notification.module';
import { PurchasemgmtModule } from './purchasemgmt/purchasemgmt.module';
import { SalesmgmtModule } from './salesmgmt/salesmgmt.module';
import { SearchModule } from './search/search.module';

/**
 * Aggregates all feature modules, grouped like the client's apps:
 * main (central data) · mastercreations (owners, businesses, masters, staff) · accounts · customermgmt ·
 * salesmgmt · inventorymgmt · purchasemgmt · notification.
 */
@Module({
  imports: [
    NotificationModule,
    ExternalLookupModule,
    MainModule,
    MastercreationsModule,
    AccountsModule,
    CustomermgmtModule,
    InventorymgmtModule,
    PurchasemgmtModule,
    SalesmgmtModule,
    EinvoiceModule,
    LookupModule,
    DashboardModule,
    SearchModule,
    AppShellModule,
  ],
  exports: [MastercreationsModule],
})
export class ModulesModule {}
