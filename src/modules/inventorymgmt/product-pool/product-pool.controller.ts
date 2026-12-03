import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ContributeToPoolDto, ImportFromPoolDto, ProductPoolQueryDto } from './product-pool.dto';
import { ProductPoolService } from './product-pool.service';

@ApiTags('Inventory · Product pool')
@Controller('product-pool')
export class ProductPoolController {
  constructor(private readonly pool: ProductPoolService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Search the common product pool (flags products already imported) (SRD 5.11)' })
  search(@CurrentUser() user: BusinessAuthUser, @Query() query: ProductPoolQueryDto) {
    return this.pool.search(user.businessId, query);
  }

  @Post('import')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Import pool products as items (masters resolved or created)' })
  import(@CurrentUser() user: BusinessAuthUser, @Body() dto: ImportFromPoolDto) {
    return this.pool.import(user, dto);
  }

  @Post('contribute')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Share one of our barcoded items with the pool' })
  contribute(@CurrentUser() user: BusinessAuthUser, @Body() dto: ContributeToPoolDto) {
    return this.pool.contribute(user, dto);
  }
}
