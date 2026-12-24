import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApprovalQueryDto, CreateApprovalRuleDto, DecideApprovalDto, RequestApprovalDto, UpdateApprovalRuleDto } from './purchase-approval.dto';
import { PurchaseApprovalService } from './purchase-approval.service';

@ApiTags('Purchase · Approvals')
@Controller()
export class PurchaseApprovalController {
  constructor(private readonly approvals: PurchaseApprovalService) {}

  @Get('purchase-approval-rules')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'List purchase approval rules (document type, amount threshold, approver)' })
  listRules(@CurrentUser() user: BusinessAuthUser) {
    return this.approvals.listRules(user.businessId);
  }

  @Post('purchase-approval-rules')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Documents at or above min_amount need approval before posting' })
  createRule(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateApprovalRuleDto) {
    return this.approvals.createRule(user, dto);
  }

  @Patch('purchase-approval-rules/:id')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Update a purchase approval rule' })
  updateRule(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateApprovalRuleDto) {
    return this.approvals.updateRule(user, id, dto);
  }

  @Get('purchase-approvals')
  @RequirePermission('purchasemgmt.order.view')
  @ApiOperation({ summary: 'Purchase approval queue (?status=pending) (SRD 4.15)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: ApprovalQueryDto) {
    return this.approvals.list(user.businessId, query);
  }

  @Post('purchase-approvals')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Request approval for a draft PO / invoice or a submitted requisition' })
  request(@CurrentUser() user: BusinessAuthUser, @Body() dto: RequestApprovalDto) {
    return this.approvals.request(user, dto);
  }

  @Post('purchase-approvals/:id/approve')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Approve a pending purchase approval request' })
  approve(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideApprovalDto) {
    return this.approvals.decide(user, id, 'approved', dto);
  }

  @Post('purchase-approvals/:id/reject')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Reject a pending purchase approval request' })
  reject(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DecideApprovalDto) {
    return this.approvals.decide(user, id, 'rejected', dto);
  }
}
