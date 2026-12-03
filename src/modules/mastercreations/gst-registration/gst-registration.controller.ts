import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateGstRegistrationDto, UpdateGstRegistrationDto } from './gst-registration.dto';
import { GstRegistrationService } from './gst-registration.service';

@ApiTags('Mastercreations · GST registrations')
@Controller()
export class GstRegistrationController {
  constructor(private readonly gst: GstRegistrationService) {}

  @Get('legal-entity-masters/:legalEntityId/gst-registrations')
  @RequirePermission('accounts.legal_entity.view')
  @ApiOperation({ summary: 'GSTINs of a legal entity' })
  list(@CurrentUser() user: BusinessAuthUser, @Param('legalEntityId', ParseUUIDPipe) legalEntityId: string) {
    return this.gst.listForEntity(user.businessId, legalEntityId);
  }

  @Post('legal-entity-masters/:legalEntityId/gst-registrations')
  @RequirePermission('accounts.legal_entity.manage')
  @ApiOperation({ summary: 'Add a GSTIN (validated; state and PAN read from it)' })
  create(
    @CurrentUser() user: BusinessAuthUser,
    @Param('legalEntityId', ParseUUIDPipe) legalEntityId: string,
    @Body() dto: CreateGstRegistrationDto,
  ) {
    return this.gst.create(user, legalEntityId, dto);
  }

  @Patch('gst-registrations/:id')
  @RequirePermission('accounts.legal_entity.manage')
  @ApiOperation({ summary: 'Change e-invoice / e-way bill switches or close a registration' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGstRegistrationDto) {
    return this.gst.update(user, id, dto);
  }
}
