import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateQuarantineDto, QuarantineActionDto, QuarantineQueryDto } from './stock-quarantine.dto';
import { StockQuarantineService } from './stock-quarantine.service';

@ApiTags('Inventory · Quarantine')
@Controller('stock-quarantines')
export class StockQuarantineController {
  constructor(private readonly quarantine: StockQuarantineService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Damaged / quarantined stock with open quantity (SRD 5.33)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: QuarantineQueryDto) {
    return this.quarantine.list(user.businessId, query);
  }

  @Post()
  @RequirePermission('inventorymgmt.quarantine.manage')
  @ApiOperation({ summary: 'Move lot quantity out of sellable stock into quarantine' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateQuarantineDto) {
    return this.quarantine.create(user, dto);
  }

  @Post(':id/release')
  @RequirePermission('inventorymgmt.quarantine.manage')
  @ApiOperation({ summary: 'Release quantity back to sellable stock' })
  release(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: QuarantineActionDto) {
    return this.quarantine.release(user, id, dto);
  }

  @Post(':id/write-off')
  @RequirePermission('inventorymgmt.quarantine.manage')
  @ApiOperation({ summary: 'Write off quarantined quantity' })
  writeOff(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: QuarantineActionDto) {
    return this.quarantine.writeOff(user, id, dto);
  }
}
