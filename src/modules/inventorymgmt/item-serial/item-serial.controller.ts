import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { SerialQueryDto } from './item-serial.dto';
import { ItemSerialService } from './item-serial.service';

@ApiTags('Inventory · Serial numbers')
@Controller('item-serials')
export class ItemSerialController {
  constructor(private readonly serials: ItemSerialService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Serial numbers with status and location (SRD 5.31)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SerialQueryDto) {
    return this.serials.list(user.businessId, query);
  }

  @Get(':serialNo')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Trace a serial: current state, lot, supplier and movement history' })
  lookup(@CurrentUser() user: BusinessAuthUser, @Param('serialNo') serialNo: string) {
    return this.serials.lookup(user.businessId, serialNo);
  }
}
