import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ReconcileStatementDto, ReconciliationQueryDto, StatementQueryDto } from './supplier-statement.dto';
import { SupplierStatementService } from './supplier-statement.service';

@ApiTags('Purchase · Supplier statements')
@Controller()
export class SupplierStatementController {
  constructor(private readonly statements: SupplierStatementService) {}

  @Get('supplier-statements/:supplierId')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'Supplier ledger: opening, invoices, returns, payments, running balance' })
  statement(@CurrentUser() user: BusinessAuthUser, @Param('supplierId', ParseUUIDPipe) supplierId: string, @Query() query: StatementQueryDto) {
    return this.statements.statement(user.businessId, supplierId, query);
  }

  @Post('supplier-statements/:supplierId/reconciliations')
  @RequirePermission('purchasemgmt.payment.manage')
  @ApiOperation({ summary: "Reconcile the supplier's statement against our books (SRD 4.17)" })
  reconcile(@CurrentUser() user: BusinessAuthUser, @Param('supplierId', ParseUUIDPipe) supplierId: string, @Body() dto: ReconcileStatementDto) {
    return this.statements.reconcile(user, supplierId, dto);
  }

  @Get('supplier-reconciliations')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'List supplier statement reconciliations' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ReconciliationQueryDto) {
    return this.statements.listReconciliations(user.businessId, query);
  }

  @Get('supplier-reconciliations/:id')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'Get a supplier statement reconciliation with matched and unmatched entries' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.statements.getReconciliation(user.businessId, id);
  }

  @Post('supplier-reconciliations/:id/reconciled')
  @RequirePermission('purchasemgmt.payment.manage')
  @ApiOperation({ summary: 'Mark a supplier statement as reconciled' })
  markReconciled(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.statements.markReconciled(user, id);
  }
}
