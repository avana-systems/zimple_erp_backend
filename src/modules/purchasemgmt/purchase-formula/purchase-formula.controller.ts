import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreatePurchaseFormulaDto, PreviewFormulaDto, UpdatePurchaseFormulaDto } from './purchase-formula.dto';
import { PurchaseFormulaService } from './purchase-formula.service';

@ApiTags('Purchase · Formulas')
@Controller('purchase-formulas')
export class PurchaseFormulaController {
  constructor(private readonly formulas: PurchaseFormulaService) {}

  @Get()
  @RequirePermission('purchasemgmt.formula.manage')
  @ApiOperation({ summary: 'List purchase formulas (markup / markdown pricing rules for new lots)' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.formulas.list(user.businessId);
  }

  @Post('preview')
  @RequirePermission('purchasemgmt.formula.manage')
  @ApiOperation({ summary: 'Which formula applies to an item and the sale rate / MRP it gives' })
  preview(@CurrentUser() user: BusinessAuthUser, @Body() dto: PreviewFormulaDto) {
    return this.formulas.preview(user.businessId, dto);
  }

  @Get(':id')
  @RequirePermission('purchasemgmt.formula.manage')
  @ApiOperation({ summary: 'Get a purchase formula' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.formulas.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('purchasemgmt.formula.manage')
  @ApiOperation({ summary: 'Create a pricing formula (applied to receipts without a sale rate) (SRD 4.11)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreatePurchaseFormulaDto) {
    return this.formulas.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('purchasemgmt.formula.manage')
  @ApiOperation({ summary: 'Update a purchase formula' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdatePurchaseFormulaDto) {
    return this.formulas.update(user, id, dto);
  }
}
