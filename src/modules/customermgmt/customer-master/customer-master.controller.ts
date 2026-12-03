import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateCustomerMasterDto, CustomerQueryDto, QuickCustomerDto, UpdateCustomerMasterDto } from './customer-master.dto';
import { CustomerMasterService } from './customer-master.service';

@ApiTags('Customers')
@Controller('customer-masters')
export class CustomerMasterController {
  constructor(private readonly customers: CustomerMasterService) {}

  @Get()
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Customer search by name, phone, GSTIN or code; with outstanding' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CustomerQueryDto) {
    return this.customers.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('customermgmt.customer.view')
  @ApiOperation({ summary: 'Customer with outstanding bills, open credit notes and recent bills' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.customers.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('customermgmt.customer.manage')
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateCustomerMasterDto) {
    return this.customers.create(user, dto);
  }

  @Post('quick')
  @RequirePermission('salesmgmt.bill.create')
  @ApiOperation({ summary: 'Quick Customer Add at the POS (name + phone; returns the existing customer for a known phone)' })
  quick(@CurrentUser() user: BusinessAuthUser, @Body() dto: QuickCustomerDto) {
    return this.customers.quickAdd(user, dto);
  }

  @Patch(':id')
  @RequirePermission('customermgmt.customer.manage')
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCustomerMasterDto) {
    return this.customers.update(user, id, dto);
  }
}
