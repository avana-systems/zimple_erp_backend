import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Query as Q } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateCounterMasterDto, UpdateCounterMasterDto } from './counter-master.dto';
import { CounterMasterService } from './counter-master.service';

@ApiTags('Sales · Counters')
@Controller('counter-masters')
export class CounterMasterController {
  constructor(private readonly service: CounterMasterService) {}

  @Get()
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto, @Q('location_master_id') location_master_id?: string) {
    return this.service.list(user.businessId, query, location_master_id ? { location_master_id } : {});
  }

  @Get(':id')
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Create (gets the next counter_master_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateCounterMasterDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCounterMasterDto) {
    return this.service.update(user, id, dto);
  }
}
