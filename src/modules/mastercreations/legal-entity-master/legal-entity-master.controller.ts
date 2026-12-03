import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateLegalEntityMasterDto, UpdateLegalEntityMasterDto } from './legal-entity-master.dto';
import { LegalEntityMasterService } from './legal-entity-master.service';

@ApiTags('Mastercreations · Legal entities')
@Controller('legal-entity-masters')
export class LegalEntityMasterController {
  constructor(private readonly entities: LegalEntityMasterService) {}

  @Get()
  @RequirePermission('accounts.legal_entity.view')
  @ApiOperation({ summary: 'Legal entities (companies) of the business' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.entities.list(user.businessId);
  }

  @Get(':id')
  @RequirePermission('accounts.legal_entity.view')
  @ApiOperation({ summary: 'One legal entity' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.entities.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('accounts.legal_entity.manage')
  @ApiOperation({ summary: 'Add a legal entity (counts against the plan limit)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLegalEntityMasterDto) {
    return this.entities.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('accounts.legal_entity.manage')
  @ApiOperation({ summary: 'Edit or deactivate a legal entity' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLegalEntityMasterDto) {
    return this.entities.update(user, id, dto);
  }
}
