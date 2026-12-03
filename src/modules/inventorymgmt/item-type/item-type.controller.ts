import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateItemTypeDto, UpdateItemTypeDto } from './item-type.dto';
import { ItemTypeService } from './item-type.service';

@ApiTags('Inventory · Item types')
@Controller('item-types')
export class ItemTypeController {
  constructor(private readonly service: ItemTypeService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto) {
    return this.service.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create (gets the next item_type_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemTypeDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemTypeDto) {
    return this.service.update(user, id, dto);
  }
}
