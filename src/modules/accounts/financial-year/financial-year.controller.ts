import { Body, Controller, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateFinancialYearDto, SetPeriodStatusDto } from './financial-year.dto';
import { FinancialYearService } from './financial-year.service';

/** Financial Year & Opening Configuration. */
@ApiTags('Accounts · Financial years')
@Controller('financial-years')
export class FinancialYearController {
  constructor(private readonly years: FinancialYearService) {}

  @Get()
  @RequirePermission('accounts.financial_year.view')
  @ApiQuery({ name: 'legal_entity_master_id', required: false })
  @ApiOperation({ summary: 'Financial years, newest first' })
  list(@CurrentUser() user: BusinessAuthUser, @Query('legal_entity_master_id') legalEntityId?: string) {
    return this.years.list(user.businessId, legalEntityId);
  }

  @Get(':id')
  @RequirePermission('accounts.financial_year.view')
  @ApiOperation({ summary: 'A financial year with its 12 periods' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.years.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('accounts.financial_year.manage')
  @ApiOperation({ summary: 'Create a financial year (+12 periods) with its books-begin date' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateFinancialYearDto) {
    return this.years.create(user, dto);
  }

  @Patch(':id/periods/:periodNo')
  @RequirePermission('accounts.financial_year.manage')
  @ApiOperation({ summary: 'Open, soft-close or lock a period' })
  setPeriodStatus(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('periodNo', ParseIntPipe) periodNo: number,
    @Body() dto: SetPeriodStatusDto,
  ) {
    return this.years.setPeriodStatus(user, id, periodNo, dto);
  }
}
