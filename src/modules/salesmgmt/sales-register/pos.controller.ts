import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { PosService } from './pos.service';
import { PosContextQueryDto, PosCustomerLookupQueryDto, PosScanQueryDto, PosUpiQrQueryDto, QuickPickQueryDto } from './sales-register.dto';

@ApiTags('Sales · POS billing')
@Controller('pos')
export class PosController {
  constructor(private readonly pos: PosService) {}

  @Get('context')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'POS header / status bar: FY + quarter, next bill no, GSTIN + e-invoice, counter, cashier, printer, held bills, payment modes, blockers' })
  context(@CurrentUser() user: BusinessAuthUser, @Query() query: PosContextQueryDto) {
    return this.pos.context(user, query);
  }

  @Get('quick-picks')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Fast pick & non-barcode items by tab: PLU, price per unit, sold by weight, on hand' })
  quickPicks(@CurrentUser() user: BusinessAuthUser, @Query() query: QuickPickQueryDto) {
    return this.pos.quickPicks(user.businessId, query);
  }

  @Get('scan')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Resolve a barcode / lot / product code / PLU / weighing-scale label: item, lots FEFO, price, GST, scheme hints' })
  scan(@CurrentUser() user: BusinessAuthUser, @Query() query: PosScanQueryDto) {
    return this.pos.scan(user, query);
  }

  @Get('customers/lookup')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Customer by mobile (exact) or name / code / GSTIN [F3]: tier, loyalty points + value, Khata outstanding / available, GSTIN, address' })
  customerLookup(@CurrentUser() user: BusinessAuthUser, @Query() query: PosCustomerLookupQueryDto) {
    return this.pos.customerLookup(user.businessId, query);
  }

  @Get('upi-qr')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'UPI intent (upi://pay…) for the amount due, rendered as a QR by the POS' })
  upiQr(@CurrentUser() user: BusinessAuthUser, @Query() query: PosUpiQrQueryDto) {
    return this.pos.upiQr(user.businessId, query);
  }
}
