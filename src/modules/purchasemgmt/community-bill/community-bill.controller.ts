import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ImportCommunityBillDto, ShareBillDto } from './community-bill.dto';
import { CommunityBillService } from './community-bill.service';

@ApiTags('Purchase · Community bill sharing')
@Controller('community-bills')
export class CommunityBillController {
  constructor(private readonly bills: CommunityBillService) {}

  @Get()
  @RequirePermission('purchasemgmt.community.manage')
  @ApiOperation({ summary: 'Bills this business has shared' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.bills.listShares(user.businessId);
  }

  @Post()
  @RequirePermission('purchasemgmt.community.manage')
  @ApiOperation({ summary: 'Share a posted sales bill: returns a share code and QR payload' })
  share(@CurrentUser() user: BusinessAuthUser, @Body() dto: ShareBillDto) {
    return this.bills.share(user, dto);
  }

  @Get(':code/preview')
  @RequirePermission('purchasemgmt.community.manage')
  @ApiOperation({ summary: 'Scan / enter a code: shared invoice preview with supplier + product matching, discrepancies and duplicate warning' })
  preview(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string) {
    return this.bills.preview(user, code);
  }

  @Post(':code/import')
  @RequirePermission('purchasemgmt.invoice.manage')
  @ApiOperation({ summary: 'Import as a purchase invoice (create the supplier if needed; mappings are remembered)' })
  import(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string, @Body() dto: ImportCommunityBillDto) {
    return this.bills.import(user, code, dto);
  }

  @Delete(':code')
  @RequirePermission('purchasemgmt.community.manage')
  @ApiOperation({ summary: 'Revoke a share' })
  revoke(@CurrentUser() user: BusinessAuthUser, @Param('code') code: string) {
    return this.bills.revoke(user, code);
  }
}
