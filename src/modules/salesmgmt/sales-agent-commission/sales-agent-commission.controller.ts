import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CommissionQueryDto, PayCommissionDto } from './sales-agent-commission.dto';
import { SalesAgentCommissionService } from './sales-agent-commission.service';

@ApiTags('Sales · Agents')
@Controller('sales-agent-commissions')
export class SalesAgentCommissionController {
  constructor(private readonly commissions: SalesAgentCommissionService) {}

  @Get()
  @RequirePermission('salesmgmt.commission.view')
  @ApiOperation({ summary: 'Commission register: one row per agent bill / return' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: CommissionQueryDto) {
    return this.commissions.list(user.businessId, query);
  }

  @Get('summary')
  @RequirePermission('salesmgmt.commission.view')
  @ApiOperation({ summary: 'Accrued and paid commission per agent' })
  summary(@CurrentUser() user: BusinessAuthUser, @Query() query: CommissionQueryDto) {
    return this.commissions.summary(user.businessId, query);
  }

  @Post('pay')
  @RequirePermission('salesmgmt.commission.manage')
  @ApiOperation({ summary: 'Mark accrued commission rows paid' })
  pay(@CurrentUser() user: BusinessAuthUser, @Body() dto: PayCommissionDto) {
    return this.commissions.pay(user, dto);
  }
}
