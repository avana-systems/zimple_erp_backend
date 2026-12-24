import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { SetClubMembersDto } from './item-club.dto';
import { ItemClubService } from './item-club.service';

@ApiTags('Inventory · Product clubs')
@Controller('item-clubs')
export class ItemClubController {
  constructor(private readonly clubs: ItemClubService) {}

  @Get()
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Club masters with member count and rolled-up stock' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.clubs.list(user.businessId);
  }

  @Get(':masterId')
  @RequirePermission('inventorymgmt.item.view')
  @ApiOperation({ summary: 'Master–slave product details: members and stock in master units (SRD 5.06)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('masterId', ParseUUIDPipe) masterId: string) {
    return this.clubs.get(user.businessId, masterId);
  }

  @Put(':masterId/members')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Create a club / club existing products under a master (SRD 5.05, 5.07)' })
  setMembers(@CurrentUser() user: BusinessAuthUser, @Param('masterId', ParseUUIDPipe) masterId: string, @Body() dto: SetClubMembersDto) {
    return this.clubs.setMembers(user, masterId, dto);
  }

  @Delete(':masterId/members/:memberId')
  @RequirePermission('inventorymgmt.item.manage')
  @ApiOperation({ summary: 'Remove a member item from a product club' })
  removeMember(@CurrentUser() user: BusinessAuthUser, @Param('masterId', ParseUUIDPipe) masterId: string, @Param('memberId', ParseUUIDPipe) memberId: string) {
    return this.clubs.removeMember(user, masterId, memberId);
  }
}
