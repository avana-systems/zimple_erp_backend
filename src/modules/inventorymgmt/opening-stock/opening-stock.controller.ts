import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { CreateOpeningStockDto, OpeningStockQueryDto, PostOpeningStockBatchDto, UpdateOpeningStockDto } from './opening-stock.dto';
import { OpeningStockService } from './opening-stock.service';

@ApiTags('Inventory · Opening stock')
@Controller('opening-stocks')
export class OpeningStockController {
  constructor(private readonly openings: OpeningStockService) {}

  @Get()
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Opening stock entries (?location_master_id=, ?financial_year_id=, ?status=)' })
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: OpeningStockQueryDto) {
    return this.openings.list(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.stock.view')
  @ApiOperation({ summary: 'Get an opening stock entry with its lines' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.openings.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.opening_stock.manage')
  @ApiOperation({ summary: 'Enter opening stock lots for a location (drafts, or post: true to post now)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateOpeningStockDto) {
    return this.openings.create(user, dto);
  }

  @Post('post')
  @RequirePermission('inventorymgmt.opening_stock.manage')
  @ApiOperation({ summary: 'Post draft entries into stock (all or nothing)' })
  postMany(@CurrentUser() user: BusinessAuthUser, @Body() dto: PostOpeningStockBatchDto) {
    return this.openings.post(user, dto.ids);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.opening_stock.manage')
  @ApiOperation({ summary: 'Edit a draft entry' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOpeningStockDto) {
    return this.openings.update(user, id, dto);
  }

  @Post(':id/post')
  @RequirePermission('inventorymgmt.opening_stock.manage')
  @ApiOperation({ summary: 'Post one draft entry' })
  post(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.openings.post(user, [id]);
  }

  @Post(':id/cancel')
  @RequirePermission('inventorymgmt.opening_stock.manage')
  @ApiOperation({ summary: 'Cancel an entry; a posted one is reversed in the stock ledger' })
  cancel(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDocumentDto) {
    return this.openings.cancel(user, id, dto);
  }
}
