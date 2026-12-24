import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateSupplierPaymentDto, OutstandingQueryDto, SupplierPaymentQueryDto } from './supplier-payment.dto';
import { SupplierPaymentService } from './supplier-payment.service';

@ApiTags('Purchase · Supplier payments')
@Controller('supplier-payments')
export class SupplierPaymentController {
  constructor(private readonly payments: SupplierPaymentService) {}

  @Get()
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'List supplier payments' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SupplierPaymentQueryDto) {
    return this.payments.list(user.businessId, query);
  }

  @Get('outstanding')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: "A supplier's open invoices: net − returns − payments, oldest due first" })
  outstanding(@CurrentUser() user: BusinessAuthUser, @Query() query: OutstandingQueryDto) {
    return this.payments.outstanding(user.businessId, query.account_master_id);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'Get a supplier payment with its bill allocations' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.payment.manage')
  @ApiOperation({ summary: 'Record a supplier payment allocated to invoices (or auto-allocated oldest first)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSupplierPaymentDto) {
    return this.payments.create(user, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('purchasemgmt.payment.manage')
  @ApiOperation({ summary: 'Cancel a supplier payment (releases its bill allocations)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.payments.cancel(user, id, dto);
  }
}
