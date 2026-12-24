import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { ApproveRequisitionDto, ConvertRequisitionDto, RejectRequisitionDto, RequisitionQueryDto, SaveRequisitionDto } from './purchase-requisition-register.dto';
import { PurchaseRequisitionRegisterService } from './purchase-requisition-register.service';

@ApiTags('Purchase · Requisitions')
@Controller('purchase-requisitions')
export class PurchaseRequisitionRegisterController {
  constructor(private readonly requisitions: PurchaseRequisitionRegisterService) {}

  @Get()
  @RequirePermission('purchasemgmt.requisition.view')
  @ApiOperation({ summary: 'List purchase requisitions' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: RequisitionQueryDto) {
    return this.requisitions.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.requisition.view')
  @ApiOperation({ summary: 'Get a purchase requisition with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requisitions.getDetail(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.requisition.manage')
  @ApiOperation({ summary: 'Raise a purchase requisition (draft) (SRD 4.13)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveRequisitionDto) {
    return this.requisitions.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('purchasemgmt.requisition.manage')
  @ApiOperation({ summary: 'Replace a draft purchase requisition' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SaveRequisitionDto) {
    return this.requisitions.replace(user, id, dto);
  }

  @Post(':id/submit')
  @RequirePermission('purchasemgmt.requisition.manage')
  @ApiOperation({ summary: 'Submit a draft requisition for approval' })
  submit(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.requisitions.submit(user, id);
  }

  @Post(':id/approve')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Approve (optionally trimming quantities)' })
  approve(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ApproveRequisitionDto) {
    return this.requisitions.approve(user, id, dto);
  }

  @Post(':id/reject')
  @RequirePermission('purchasemgmt.approval.manage')
  @ApiOperation({ summary: 'Reject a submitted requisition' })
  reject(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectRequisitionDto) {
    return this.requisitions.reject(user, id, dto);
  }

  @Post(':id/convert')
  @RequirePermission('purchasemgmt.order.manage')
  @ApiOperation({ summary: 'Create draft purchase orders (one per supplier) from an approved requisition' })
  convert(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertRequisitionDto) {
    return this.requisitions.convert(user, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('purchasemgmt.requisition.manage')
  @ApiOperation({ summary: 'Cancel a purchase requisition' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.requisitions.cancel(user, id, dto);
  }
}
