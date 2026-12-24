import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { UpdateSalesSettingDto } from './sales-setting.dto';
import { SalesSettingService } from './sales-setting.service';

@ApiTags('Sales · Settings')
@Controller('sales-settings')
export class SalesSettingController {
  constructor(private readonly settings: SalesSettingService) {}

  @Get()
  @RequirePermission('salesmgmt.master.view')
  @ApiOperation({ summary: 'POS settings: GST-inclusive pricing, discount limits, rounding, credit, shifts, numbering' })
  get(@CurrentUser() user: BusinessAuthUser) {
    return this.settings.get(user.businessId);
  }

  @Patch()
  @RequirePermission('salesmgmt.master.manage')
  @ApiOperation({ summary: 'Update sales settings (pricing, discounts, rounding, numbering, shifts, scale labels, quotations)' })
  update(@CurrentUser() user: BusinessAuthUser, @Body() dto: UpdateSalesSettingDto) {
    return this.settings.update(user, dto);
  }
}
