import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateRoleMasterDto } from './role-master.dto';
import { RoleMasterService } from './role-master.service';

@ApiTags('Mastercreations · Roles')
@Controller('role-masters')
export class RoleMasterController {
  constructor(private readonly roles: RoleMasterService) {}

  @Get()
  @RequirePermission('mastercreations.role.view')
  @ApiOperation({ summary: 'Roles of the current business with their permission codes' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.roles.list(user.businessId);
  }

  @Post()
  @RequirePermission('mastercreations.role.manage')
  @ApiOperation({ summary: 'Create a role (gets the next role_master_code for the business)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateRoleMasterDto) {
    return this.roles.create(user, dto);
  }
}
