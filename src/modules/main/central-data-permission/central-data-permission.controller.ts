import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CentralDataPermissionService } from './central-data-permission.service';

@ApiTags('Main · Central data')
@ApiBearerAuth()
@Controller('central-data/permissions')
export class CentralDataPermissionController {
  constructor(private readonly permissions: CentralDataPermissionService) {}

  @Get()
  @ApiOperation({ summary: 'Permission catalogue (module / action)' })
  list() {
    return this.permissions.list();
  }
}
