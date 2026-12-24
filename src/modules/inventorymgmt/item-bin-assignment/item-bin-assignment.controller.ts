import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { AssignBinDto, BinAssignmentQueryDto } from './item-bin-assignment.dto';
import { ItemBinAssignmentService } from './item-bin-assignment.service';

@ApiTags('Inventory · Bins')
@Controller('item-bin-assignments')
export class ItemBinAssignmentController {
  constructor(private readonly bins: ItemBinAssignmentService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Item ↔ bin assignments (filter by item, location or bin) (SRD 5.32)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: BinAssignmentQueryDto) {
    return this.bins.list(user.businessId, query);
  }

  @Put()
  @RequirePermission('inventorymgmt.bin.manage')
  @ApiOperation({ summary: 'Assign an item to a bin at a location (replaces its current assignment there)' })
  assign(@CurrentUser() user: BusinessAuthUser, @Body() dto: AssignBinDto) {
    return this.bins.assign(user, dto);
  }

  @Delete(':id')
  @RequirePermission('inventorymgmt.bin.manage')
  @ApiOperation({ summary: 'Remove an item-to-bin assignment' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bins.remove(user, id);
  }
}
