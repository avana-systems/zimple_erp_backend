import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateLocationTypeDto, UpdateLocationTypeDto } from './location-type.dto';
import { LocationTypeService } from './location-type.service';

@ApiTags('Mastercreations · Location types')
@Controller('location-types')
export class LocationTypeController {
  constructor(private readonly types: LocationTypeService) {}

  @Get()
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({ summary: "The business's location types (seeded from central data at registration)" })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.types.list(user.businessId);
  }

  @Post()
  @RequirePermission('mastercreations.location_type.manage')
  @ApiOperation({ summary: 'Add a location type (gets the next location_type_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLocationTypeDto) {
    return this.types.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.location_type.manage')
  @ApiOperation({ summary: 'Edit or deactivate a location type' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLocationTypeDto) {
    return this.types.update(user, id, dto);
  }
}
