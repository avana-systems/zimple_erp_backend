import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Query as Q } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateAccountsGroupDto, UpdateAccountsGroupDto } from './accounts-group.dto';
import { AccountsGroupService } from './accounts-group.service';

@ApiTags('Accounts · Groups')
@Controller('accounts-groups')
export class AccountsGroupController {
  constructor(private readonly service: AccountsGroupService) {}

  @Get()
  @RequirePermission('accounts.accounts_master.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto, @Q('nature_of_group_id') nature_of_group_id?: string) {
    return this.service.list(user.businessId, query, nature_of_group_id ? { nature_of_group_id } : {});
  }

  @Get(':id')
  @RequirePermission('accounts.accounts_master.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('accounts.accounts_master.manage')
  @ApiOperation({ summary: 'Create (gets the next acc_grp_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateAccountsGroupDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('accounts.accounts_master.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountsGroupDto) {
    return this.service.update(user, id, dto);
  }
}
