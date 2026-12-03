import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Query as Q } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateItemSubGroupDto, UpdateItemSubGroupDto } from './item-sub-group.dto';
import { ItemSubGroupService } from './item-sub-group.service';

@ApiTags('Inventory · Sub groups')
@Controller('item-sub-groups')
export class ItemSubGroupController {
  constructor(private readonly service: ItemSubGroupService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto, @Q('item_group_id') item_group_id?: string) {
    return this.service.list(user.businessId, query, item_group_id ? { item_group_id } : {});
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create (gets the next item_sub_group_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemSubGroupDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemSubGroupDto) {
    return this.service.update(user, id, dto);
  }
}
