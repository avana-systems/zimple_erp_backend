import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../common/auth/auth-user.interface';
import { CurrentUser, EmployeeAllowed, RequireBusiness } from '../../common/auth/decorators';
import { GlobalSearchQueryDto } from './search.dto';
import { SearchService } from './search.service';

@ApiTags('Search')
@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  /** Any signed-in user of the business; each group is filtered by the caller's own view permissions. */
  @Get()
  @EmployeeAllowed()
  @RequireBusiness()
  @ApiOperation({
    summary: '⌘K "Search transactions, accounts, HSN…": bills, orders, quotations, returns, purchase invoices / orders, customers, ledgers, items, HSN — only groups the caller may view',
  })
  search(@CurrentUser() user: BusinessAuthUser, @Query() query: GlobalSearchQueryDto) {
    return this.searchService.search(user, query);
  }
}
