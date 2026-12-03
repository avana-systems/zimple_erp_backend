import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CentralDataLocationTypeService } from './central-data-location-type.service';

@ApiTags('Main · Central data')
@ApiBearerAuth()
@Controller('central-data/location-types')
export class CentralDataLocationTypeController {
  constructor(private readonly types: CentralDataLocationTypeService) {}

  @Get()
  @ApiOperation({ summary: 'Starter location types copied into every new business' })
  list() {
    return this.types.listActive();
  }
}
