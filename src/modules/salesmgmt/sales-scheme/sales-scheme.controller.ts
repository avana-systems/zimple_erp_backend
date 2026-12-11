import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import {
  CreateSalesCouponDto,
  CreateSalesSchemeDto,
  SalesCouponQueryDto,
  SalesSchemeQueryDto,
  UpdateSalesCouponDto,
  UpdateSalesSchemeDto,
} from './sales-scheme.dto';
import { SalesSchemeService } from './sales-scheme.service';

@ApiTags('Sales · Schemes & coupons')
@Controller()
export class SalesSchemeController {
  constructor(private readonly schemes: SalesSchemeService) {}

  @Get('sales-schemes')
  @RequirePermission('salesmgmt.scheme.view')
  @ApiOperation({ summary: 'POS schemes (status=live: active and valid today; item_master_id: schemes covering an item)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesSchemeQueryDto) {
    return this.schemes.listSchemes(user.businessId, query);
  }

  @Get('sales-schemes/:id')
  @RequirePermission('salesmgmt.scheme.view')
  @ApiOperation({ summary: 'Scheme with its targets (item / category / group / sub group / brand)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.schemes.getScheme(user.businessId, id);
  }

  @Post('sales-schemes')
  @RequirePermission('salesmgmt.scheme.manage')
  @ApiOperation({ summary: 'Create a scheme: multi_buy ("Buy 2 @ ₹50"), buy_x_get_y, item_discount, bill_discount' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesSchemeDto) {
    return this.schemes.createScheme(user, dto);
  }

  @Patch('sales-schemes/:id')
  @RequirePermission('salesmgmt.scheme.manage')
  @ApiOperation({ summary: 'Edit / deactivate a scheme; targets, when sent, replace the current ones' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSalesSchemeDto) {
    return this.schemes.updateScheme(user, id, dto);
  }

  @Get('sales-coupons')
  @RequirePermission('salesmgmt.scheme.view')
  @ApiOperation({ summary: 'Coupons with used count (posted bills)' })
  listCoupons(@CurrentUser() user: BusinessAuthUser, @Query() query: SalesCouponQueryDto) {
    return this.schemes.listCoupons(user.businessId, query);
  }

  @Get('sales-coupons/:id')
  @RequirePermission('salesmgmt.scheme.view')
  @ApiOperation({ summary: 'Coupon details' })
  getCoupon(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.schemes.getCoupon(user.businessId, id);
  }

  @Post('sales-coupons')
  @RequirePermission('salesmgmt.scheme.manage')
  @ApiOperation({ summary: 'Create a coupon code (percent / amount, min bill, validity, usage limits)' })
  createCoupon(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateSalesCouponDto) {
    return this.schemes.createCoupon(user, dto);
  }

  @Patch('sales-coupons/:id')
  @RequirePermission('salesmgmt.scheme.manage')
  @ApiOperation({ summary: 'Edit / deactivate a coupon' })
  updateCoupon(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSalesCouponDto) {
    return this.schemes.updateCoupon(user, id, dto);
  }
}
