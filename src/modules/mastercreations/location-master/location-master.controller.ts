import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateLocationMasterDto, UpdateLocationMasterDto } from './location-master.dto';
import { LocationMasterService } from './location-master.service';

/** Branch Creation / Setup. */
@ApiTags('Mastercreations · Locations (branches)')
@Controller('location-masters')
export class LocationMasterController {
  constructor(private readonly locations: LocationMasterService) {}

  @Get()
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: 'Locations (stores, warehouses, offices) of the business' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.locations.list(user.businessId);
  }

  @Get(':id')
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: 'One location' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.locations.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'Create a location (counts against the plan limit)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLocationMasterDto) {
    return this.locations.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.location.manage')
  @ApiOperation({ summary: 'Edit or deactivate a location' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLocationMasterDto) {
    return this.locations.update(user, id, dto);
  }
}
