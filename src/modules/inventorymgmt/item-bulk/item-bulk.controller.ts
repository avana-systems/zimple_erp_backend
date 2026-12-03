import { Body, Controller, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { BulkEditDto, BulkImportDto } from './item-bulk.dto';
import { ItemBulkService } from './item-bulk.service';

@ApiTags('Inventory · Bulk')
@Controller('item-bulk')
export class ItemBulkController {
  constructor(private readonly bulk: ItemBulkService) {}

  @Post('import')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Bulk product import with per-row report (dry_run to validate only) (SRD 5.09)' })
  import(@CurrentUser() user: BusinessAuthUser, @Body() dto: BulkImportDto) {
    return this.bulk.import(user, dto);
  }

  @Patch()
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Bulk product edit: classification, GST, shelf, active, % price change (SRD 5.10)' })
  edit(@CurrentUser() user: BusinessAuthUser, @Body() dto: BulkEditDto) {
    return this.bulk.edit(user, dto);
  }
}
