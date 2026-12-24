import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { CreateLocationTypeDto, UpdateLocationTypeDto } from './location-type.dto';
import { LocationTypeService } from './location-type.service';

const EXAMPLE_TYPE = {
  id: 't1…',
  location_type_code: 2,
  location_type_name: 'Warehouse',
  purpose: 'Holds and moves stock; no sales',
  is_sale_permitted: false,
  is_purchase_permitted: true,
  is_stock_permitted: true,
  is_production_permitted: false,
  employee_limit: null,
  is_active: true,
};

const NAME_TAKEN = {
  message: 'Location type "Warehouse" already exists',
  details: { code: 'LOCATION_TYPE_NAME_TAKEN', field: 'location_type_name', existing_id: 't1…' },
};

@ApiTags('Mastercreations · Location types')
@Controller('location-types')
export class LocationTypeController {
  constructor(private readonly types: LocationTypeService) {}

  @Get()
  @RequirePermission('mastercreations.location.view')
  @ApiOperation({
    summary: '"Location Type *" dropdown: the business\'s types (seeded at registration) with badge and active location count',
    description: 'location_tag: MFG if production is permitted, else POS if sale, else WH if stock, else HQ for a "Head Office" type, else OFC.',
  })
  @ApiDataResponse(200, 'Location types', [{ ...EXAMPLE_TYPE, location_tag: 'WH', active_locations: 1 }])
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.types.listWithUsage(user.businessId);
  }

  @Post()
  @RequirePermission('mastercreations.location_type.manage')
  @ApiOperation({
    summary: '"Save Location Type": add a location type (gets the next location_type_code)',
    description: 'employee_limit 0 means no limit. Names are unique per business, ignoring case.',
  })
  @ApiDataResponse(201, 'Location type created', EXAMPLE_TYPE)
  @ApiErrorResponse(409, ['LOCATION_TYPE_NAME_TAKEN'], NAME_TAKEN)
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLocationTypeDto) {
    return this.types.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.location_type.manage')
  @ApiOperation({ summary: 'Edit or deactivate a location type' })
  @ApiDataResponse(200, 'Location type updated', EXAMPLE_TYPE)
  @ApiErrorResponse(404, ['LOCATION_TYPE_NOT_FOUND'], { message: 'Location type not found', details: { code: 'LOCATION_TYPE_NOT_FOUND' } })
  @ApiErrorResponse(409, ['LOCATION_TYPE_NAME_TAKEN'], NAME_TAKEN)
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLocationTypeDto) {
    return this.types.update(user, id, dto);
  }
}
