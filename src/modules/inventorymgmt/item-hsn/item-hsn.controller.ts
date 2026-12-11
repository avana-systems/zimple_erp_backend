import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateItemHsnDto, UpdateItemHsnDto } from './item-hsn.dto';
import { ItemHsnService } from './item-hsn.service';

@ApiTags('Inventory · HSN / SAC')
@Controller('item-hsns')
export class ItemHsnController {
  constructor(private readonly service: ItemHsnService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto) {
    return this.service.list(user.businessId, query);
  }

  @Get('verify/:code')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: '"Verify" HSN / SAC: format, chapter description, e-invoice digit rules, and the HSN master row (default GST slab) if known' })
  verify(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string) {
    return this.service.verify(user.businessId, code);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create (gets the next item_hsn_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateItemHsnDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateItemHsnDto) {
    return this.service.update(user, id, dto);
  }
}
