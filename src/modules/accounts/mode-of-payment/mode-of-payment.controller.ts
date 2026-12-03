import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { MasterListQueryDto } from '../../../common/dto/master-list-query.dto';
import { CreateModeOfPaymentDto, UpdateModeOfPaymentDto } from './mode-of-payment.dto';
import { ModeOfPaymentService } from './mode-of-payment.service';

@ApiTags('Accounts · Payment modes')
@Controller('mode-of-payments')
export class ModeOfPaymentController {
  constructor(private readonly service: ModeOfPaymentService) {}

  @Get()
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'List (?search=, ?is_active=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: MasterListQueryDto) {
    return this.service.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'One record' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Create (gets the next mop_code)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateModeOfPaymentDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Edit or deactivate' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateModeOfPaymentDto) {
    return this.service.update(user, id, dto);
  }
}
