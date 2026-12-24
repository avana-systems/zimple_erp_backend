import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { CreateLabelTemplateDto, RenderLabelsDto, UpdateLabelTemplateDto } from './barcode-label-template.dto';
import { BarcodeLabelTemplateService } from './barcode-label-template.service';

@ApiTags('Inventory · Label designer')
@Controller('barcode-label-templates')
export class BarcodeLabelTemplateController {
  constructor(private readonly templates: BarcodeLabelTemplateService) {}

  @Get()
  @RequirePermission('inventorymgmt.price_tag.print')
  @ApiOperation({ summary: 'List barcode label templates' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.templates.list(user.businessId);
  }

  @Get(':id')
  @RequirePermission('inventorymgmt.price_tag.print')
  @ApiOperation({ summary: 'Get a barcode label template (layout, fields, size)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.templates.get(user.businessId, id);
  }

  @Post()
  @RequirePermission('inventorymgmt.label.manage')
  @ApiOperation({ summary: 'Design a label: size, columns, symbology and placed fields (SRD 5.13)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateLabelTemplateDto) {
    return this.templates.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('inventorymgmt.label.manage')
  @ApiOperation({ summary: 'Update a barcode label template' })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLabelTemplateDto) {
    return this.templates.update(user, id, dto);
  }

  @Post(':id/render')
  @RequirePermission('inventorymgmt.price_tag.print')
  @ApiOperation({ summary: 'Print labels with this template: logs the run, returns layout + label data (SRD 5.14)' })
  render(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RenderLabelsDto) {
    return this.templates.render(user, id, dto);
  }
}
