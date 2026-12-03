import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Query as Q } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateBinLocationDto, UpdateBinLocationDto } from './bin-location.dto';
import { BinLocationService } from './bin-location.service';

@ApiTags('Inventory · Bins')
@Controller('bin-locations')
export class BinLocationController {
  constructor(private readonly service: BinLocationService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto, @Q('location_master_id') location_master_id?: string) {
    return this.service.list(user.businessId, query, location_master_id ? { location_master_id } : {});
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.bin.manage')
  @ApiOperation({ summary: 'Create (gets the next bin_location_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateBinLocationDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.bin.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBinLocationDto) {
    return this.service.update(user, id, dto);
  }
}
