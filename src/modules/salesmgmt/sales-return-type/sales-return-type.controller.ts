import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateSalesReturnTypeDto, UpdateSalesReturnTypeDto } from './sales-return-type.dto';
import { SalesReturnTypeService } from './sales-return-type.service';

@ApiTags('Sales · Return reasons')
@Controller('sales-return-types')
export class SalesReturnTypeController {
  constructor(private readonly service: SalesReturnTypeService) {}

  @Get()
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto) {
    return this.service.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Create (gets the next sales_return_type_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesReturnTypeDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSalesReturnTypeDto) {
    return this.service.update(user, id, dto);
  }
}
