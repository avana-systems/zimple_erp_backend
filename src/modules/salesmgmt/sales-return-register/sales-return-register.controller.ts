import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateSalesReturnDto, SalesReturnQueryDto } from './sales-return-register.dto';
import { SalesReturnRegisterService } from './sales-return-register.service';

@ApiTags('Sales · Returns & refunds')
@Controller()
export class SalesReturnRegisterController {
  constructor(private readonly returns: SalesReturnRegisterService) {}

  @Get('sales-returns')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Sales return register (SRD 3.05)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesReturnQueryDto) {
    return this.returns.list(user.businessId, query);
  }

  @Get('sales-refunds')
  @RequirePermission('salesmgmt.return.view')
  @ApiOperation({ summary: 'Refund register: cash / bank / original-mode refunds and credit notes issued (SRD 3.06)' })
  refunds(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesReturnQueryDto) {
    return this.returns.refunds(user.businessId, query);
  }

  @Get('sales-returns/:id')
  @RequirePermission('salesmgmt.return.view')
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.returns.getDetail(user.businessId, id);
  }

  @Post('sales-returns')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Take a return (SRD 3.04): restock or quarantine, refund by cash / original mode / bank / credit note' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesReturnDto) {
    return this.returns.create(user, dto);
  }

  @Post('sales-returns/:id/cancel')
  @RequirePermission('salesmgmt.return.manage')
  @ApiOperation({ summary: 'Cancel a return (its credit note must be unredeemed)' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.returns.cancel(user, id, dto);
  }
}
