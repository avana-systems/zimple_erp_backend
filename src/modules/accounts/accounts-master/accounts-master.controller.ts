import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { AccountsMasterQueryDto, CreateAccountsMasterDto, CreateSupplierDto, UpdateAccountsMasterDto } from './accounts-master.dto';
import { SUPPLIER_GROUP_KEY } from './accounts-master.interface';
import { AccountsMasterService } from './accounts-master.service';

@ApiTags('Accounts · Accounts / suppliers')
@Controller('accounts-masters')
export class AccountsMasterController {
  constructor(private readonly accounts: AccountsMasterService) {}

  @Get()
  @RequirePermission('accounts.accounts_master.view')
  @ApiOperation({ summary: 'Ledger accounts (?group_key=sundry_creditors for suppliers, ?search=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: AccountsMasterQueryDto) {
    return this.accounts.list(user.businessId, query);
  }

  @Get('suppliers')
  @RequirePermission('accounts.accounts_master.view')
  @ApiOperation({ summary: 'Distributor / Supplier Master: accounts in Sundry Creditors' })
  suppliers(@CurrentUser() user: BusinessAuthUser, @Query() query: AccountsMasterQueryDto) {
    return this.accounts.list(user.businessId, { ...query, group_key: SUPPLIER_GROUP_KEY });
  }

  @Post('suppliers')
  @RequirePermission('accounts.accounts_master.manage')
  @ApiOperation({ summary: 'Create a supplier (placed in Sundry Creditors; GSTIN validated)' })
  createSupplier(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSupplierDto) {
    return this.accounts.createSupplier(user, dto);
  }

  @Get(':id')
  @RequirePermission('accounts.accounts_master.view')
  @ApiOperation({ summary: 'One account' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('accounts.accounts_master.manage')
  @ApiOperation({ summary: 'Create a ledger account in any group' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateAccountsMasterDto) {
    return this.accounts.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('accounts.accounts_master.manage')
  @ApiOperation({ summary: 'Edit or deactivate an account' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAccountsMasterDto) {
    return this.accounts.update(user, id, dto);
  }
}
