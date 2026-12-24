import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ReorderLevelQueryDto, UpsertReorderLevelDto } from './item-reorder-level.dto';
import { ItemReorderLevelService } from './item-reorder-level.service';

@ApiTags('Inventory · Reorder levels')
@Controller('item-reorder-levels')
export class ItemReorderLevelController {
  constructor(private readonly levels: ItemReorderLevelService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List reorder levels (min / max / reorder qty per item and location)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ReorderLevelQueryDto) {
    return this.levels.list(user.businessId, query);
  }

  @Put()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Set min / reorder / max quantity of an item at a location (upsert)' })
  upsert(@CurrentUser() user: BusinessAuthUser, @Body() dto: UpsertReorderLevelDto) {
    return this.levels.upsert(user, dto);
  }

  @Delete(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Delete a reorder level' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.levels.remove(user, id);
  }
}
