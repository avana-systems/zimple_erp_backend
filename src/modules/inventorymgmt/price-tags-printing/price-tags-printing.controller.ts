import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { PriceTagsQueryDto, PrintPriceTagsDto } from './price-tags-printing.dto';
import { PriceTagsPrintingService } from './price-tags-printing.service';

@ApiTags('Inventory · Price tags')
@Controller('price-tags-printings')
export class PriceTagsPrintingController {
  constructor(private readonly tags: PriceTagsPrintingService) {}

  @Get()
  @RequirePermission('inventorymgmt.price_tag.print')
  @ApiOperation({ summary: 'Price tag print log' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: PriceTagsQueryDto) {
    return this.tags.list(user.businessId, query);
  }

  @Post()
  @RequirePermission('inventorymgmt.price_tag.print')
  @ApiOperation({ summary: 'Log a print run and get label data (child barcode, MRP, sale rate, discount)' })
  print(@CurrentUser() user: BusinessAuthUser, @Body() dto: PrintPriceTagsDto) {
    return this.tags.print(user, dto);
  }
}
