import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Query as Q } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateItemGroupDto, UpdateItemGroupDto } from './item-group.dto';
import { ItemGroupService } from './item-group.service';

@ApiTags('Inventory · Groups')
@Controller('item-groups')
export class ItemGroupController {
  constructor(private readonly service: ItemGroupService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto, @Q('item_category_id') item_category_id?: string) {
    return this.service.list(user.businessId, query, item_category_id ? { item_category_id } : {});
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create (gets the next item_group_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemGroupDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemGroupDto) {
    return this.service.update(user, id, dto);
  }
}
