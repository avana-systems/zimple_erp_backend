import { Module } from '@nestjs/common';
import { ModeOfPaymentModule } from '../accounts/mode-of-payment/mode-of-payment.module';
import { CashierShiftModule } from './cashier-shift/cashier-shift.module';
import { CounterMasterModule } from './counter-master/counter-master.module';
import { CreditNoteModule } from './credit-note/credit-note.module';
import { DayEndClosingModule } from './day-end-closing/day-end-closing.module';
import { SalesAgentCommissionModule } from './sales-agent-commission/sales-agent-commission.module';
import { SalesAgentMasterModule } from './sales-agent-master/sales-agent-master.module';
import { SalesBillPendingModule } from './sales-bill-pending/sales-bill-pending.module';
import { SalesDefaultsSeeder } from './sales-defaults.seeder';
import { SalesDeliveryChallanRegisterModule } from './sales-delivery-challan-register/sales-delivery-challan-register.module';
import { SalesDocumentModule } from './sales-document/sales-document.module';
import { SalesOrderRegisterModule } from './sales-order-register/sales-order-register.module';
import { SalesProformaRegisterModule } from './sales-proforma-register/sales-proforma-register.module';
import { SalesQuotationRegisterModule } from './sales-quotation-register/sales-quotation-register.module';
import { SalesRegisterModule } from './sales-register/sales-register.module';
import { SalesReturnRegisterModule } from './sales-return-register/sales-return-register.module';
import { SalesReturnTypeModule } from './sales-return-type/sales-return-type.module';
import { SalesSchemeModule } from './sales-scheme/sales-scheme.module';
import { SalesSettingModule } from './sales-setting/sales-setting.module';
import { SalesTypeModule } from './sales-type/sales-type.module';

/**
 * Client module `salesmgmt`: POS billing, returns, refunds, credit notes, quotations → orders → proformas /
 * delivery challans, counters, shifts, tenders, day end, sales agents and commission.
 */
@Module({
  imports: [
    ModeOfPaymentModule,
    SalesTypeModule,
    SalesReturnTypeModule,
    CounterMasterModule,
    SalesAgentMasterModule,
    SalesSettingModule,
    SalesSchemeModule,
    SalesDocumentModule,
    SalesRegisterModule,
    SalesBillPendingModule,
    SalesReturnRegisterModule,
    CreditNoteModule,
    CashierShiftModule,
    DayEndClosingModule,
    SalesAgentCommissionModule,
    SalesQuotationRegisterModule,
    SalesOrderRegisterModule,
    SalesProformaRegisterModule,
    SalesDeliveryChallanRegisterModule,
  ],
  providers: [SalesDefaultsSeeder],
  exports: [SalesRegisterModule],
})
export class SalesmgmtModule {}
