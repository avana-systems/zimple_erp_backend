import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ConsignmentQueryDto, ItemLotQueryDto, StockItemSummaryQueryDto, StockLedgerQueryDto, StockOnHandQueryDto, StockValuationQueryDto } from './stock-register.dto';
import { StockRegisterService } from './stock-register.service';

/** Stock enquiry: on hand, item summary, ledger and lots. Stock is changed only by posting documents. */
@ApiTags('Inventory · Stock')
@Controller()
export class StockRegisterController {
  constructor(private readonly stock: StockRegisterService) {}

  @Get('stock-registers')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'On hand per lot and location (?location_master_id=, ?item_master_id=, ?search=, ?expiring_before=)' })
  onHand(@CurrentUser() user: BusinessAuthUser, @Query() query: StockOnHandQueryDto) {
    return this.stock.onHand(user.businessId, query);
  }

  @Get('stock-registers/items')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Quantity and value per item across lots' })
  itemSummary(@CurrentUser() user: BusinessAuthUser, @Query() query: StockItemSummaryQueryDto) {
    return this.stock.itemSummary(user.businessId, query);
  }

  @Get('stock-ledgers')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Stock ledger (append-only movements with running balance)' })
  ledger(@CurrentUser() user: BusinessAuthUser, @Query() query: StockLedgerQueryDto) {
    return this.stock.ledger(user.businessId, query);
  }

  @Get('item-child-barcodes')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Lots (child barcodes) with total on hand' })
  lots(@CurrentUser() user: BusinessAuthUser, @Query() query: ItemLotQueryDto) {
    return this.stock.lots(user.businessId, query);
  }

  @Get('stock-valuation')
  @RequirePermission('inventorymgmt.valuation.view')
  @ApiOperation({ summary: 'Stock valuation as of a date by lot cost, weighted average or FIFO (SRD 5.29)' })
  valuation(@CurrentUser() user: BusinessAuthUser, @Query() query: StockValuationQueryDto) {
    return this.stock.valuation(user.businessId, query);
  }

  @Get('consignment-stock')
  @RequirePermission('inventorymgmt.valuation.view')
  @ApiOperation({ summary: 'Supplier-attributed / consignment lots: on hand, sold and cost payable (SRD 5.35)' })
  consignment(@CurrentUser() user: BusinessAuthUser, @Query() query: ConsignmentQueryDto) {
    return this.stock.consignment(user.businessId, query);
  }
}
