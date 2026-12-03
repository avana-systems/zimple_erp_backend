import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateStockManipulationTypeDto, UpdateStockManipulationTypeDto } from './stock-manipulation-type.dto';
import { StockManipulationTypeService } from './stock-manipulation-type.service';

@ApiTags('Inventory · Adjustment types')
@Controller('stock-manipulation-types')
export class StockManipulationTypeController {
  constructor(private readonly service: StockManipulationTypeService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto) {
    return this.service.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.stock_adjustment.manage')
  @ApiOperation({ summary: 'Create (gets the next stock_manipulation_type_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateStockManipulationTypeDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.stock_adjustment.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateStockManipulationTypeDto) {
    return this.service.update(user, id, dto);
  }
}
