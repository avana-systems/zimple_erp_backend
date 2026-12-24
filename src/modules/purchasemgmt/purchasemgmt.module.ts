import { Module } from '@nestjs/common';
import { CommunityBillModule } from './community-bill/community-bill.module';
import { PurchaseBillPendingModule } from './purchase-bill-pending/purchase-bill-pending.module';
import { PurchaseApprovalModule } from './purchase-approval/purchase-approval.module';
import { PurchaseChallanRegisterModule } from './purchase-challan-register/purchase-challan-register.module';
import { PurchaseChallanReturnRegisterModule } from './purchase-challan-return-register/purchase-challan-return-register.module';
import { PurchaseFormulaModule } from './purchase-formula/purchase-formula.module';
import { PurchaseInvoiceRegisterModule } from './purchase-invoice-register/purchase-invoice-register.module';
import { PurchaseOrderEntryModule } from './purchase-order-entry/purchase-order-entry.module';
import { PurchaseOrderRegisterModule } from './purchase-order-register/purchase-order-register.module';
import { PurchasePriceHistoryModule } from './purchase-price-history/purchase-price-history.module';
import { PurchaseRequisitionRegisterModule } from './purchase-requisition-register/purchase-requisition-register.module';
import { PurchaseReturnsRegisterModule } from './purchase-returns-register/purchase-returns-register.module';
import { ReorderSuggestionModule } from './reorder-suggestion/reorder-suggestion.module';
import { SupplierPaymentModule } from './supplier-payment/supplier-payment.module';
import { SupplierQuotationRegisterModule } from './supplier-quotation-register/supplier-quotation-register.module';
import { SupplierStatementModule } from './supplier-statement/supplier-statement.module';

/**
 * Client module `purchasemgmt`: requisitions → supplier quotations → orders (approvals) → GRN (returns) →
 * invoices (entry screen, held bills, community bill import) → returns; formulas, reorder, price history, supplier payments and statements.
 */
@Module({
  imports: [
    PurchaseOrderRegisterModule,
    PurchaseOrderEntryModule,
    PurchaseChallanRegisterModule,
    PurchaseChallanReturnRegisterModule,
    PurchaseInvoiceRegisterModule,
    PurchaseReturnsRegisterModule,
    PurchaseFormulaModule,
    PurchaseApprovalModule,
    PurchaseRequisitionRegisterModule,
    SupplierQuotationRegisterModule,
    ReorderSuggestionModule,
    PurchasePriceHistoryModule,
    SupplierPaymentModule,
    SupplierStatementModule,
    CommunityBillModule,
    PurchaseBillPendingModule,
  ],
})
export class PurchasemgmtModule {}
