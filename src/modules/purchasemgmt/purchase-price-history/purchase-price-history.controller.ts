import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { PriceHistoryQueryDto } from './purchase-price-history.dto';
import { PurchasePriceHistoryService } from './purchase-price-history.service';

@ApiTags('Purchase · Price history')
@Controller('purchase-price-history')
export class PurchasePriceHistoryController {
  constructor(private readonly history: PurchasePriceHistoryService) {}

  @Get()
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'Purchase price history from posted invoices (SRD 4.16)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PriceHistoryQueryDto) {
    return this.history.list(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('purchasemgmt.payment.view')
  @ApiOperation({ summary: 'Min / max / average landed cost and last rate per supplier' })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: PriceHistoryQueryDto) {
    return this.history.summary(user.businessId, query);
  }
}
