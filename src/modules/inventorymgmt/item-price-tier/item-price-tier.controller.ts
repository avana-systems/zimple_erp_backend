import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ReplacePriceTiersDto } from './item-price-tier.dto';
import { ItemPriceTierService } from './item-price-tier.service';

@ApiTags('Inventory · Item Tier Pricing')
@Controller('item-masters')
export class ItemPriceTierController {
  constructor(private readonly tiers: ItemPriceTierService) {}

  @Get(':id/price-tiers')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Tier Pricing of an item: T1…Tn with Qty ≥, sale rate and markdown % off MRP' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.tiers.get(user.businessId, id);
  }

  @Put(':id/price-tiers')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Replace the tiers (empty list removes tier pricing); used by sales documents when no rate is sent' })
  replace(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplacePriceTiersDto) {
    return this.tiers.replace(user, id, dto);
  }
}
