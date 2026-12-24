import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import { EmployeeDraftQueryDto, SaveEmployeeDraftDto, UpdateEmployeeDraftDto } from '../employee-master/employee-master.dto';
import { EmployeeDraftService } from './employee-draft.service';

const EXAMPLE_DRAFT = {
  id: 'd71a…',
  employee_master_id: null,
  draft_title: 'Rahul Sharma',
  payload: { first_name: 'Rahul', last_name: 'Sharma', mobile: '9876543210' },
  updated_at: '2026-12-24T05:54:00.000Z',
};

@ApiTags('Mastercreations · Employees')
@Controller('employee-drafts')
export class EmployeeDraftController {
  constructor(private readonly drafts: EmployeeDraftService) {}

  @Get()
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'My saved employee drafts, newest first' })
  @ApiDataResponse(200, 'Drafts of the signed-in user', [EXAMPLE_DRAFT])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: EmployeeDraftQueryDto) {
    return this.drafts.list(user, query);
  }

  @Get(':id')
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'One draft, to load back into the form (password and bank account number must be typed again)' })
  @ApiDataResponse(200, 'Draft', EXAMPLE_DRAFT)
  @ApiErrorResponse(404, ['DRAFT_NOT_FOUND'], { message: 'Draft not found', details: { code: 'DRAFT_NOT_FOUND' } })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.get(user, id);
  }

  @Post()
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({
    summary: '"Save as Draft": store the employee form as typed, without validation',
    description:
      'password and bank_acc_num are dropped before storing. Documents are not part of a draft (upload them after saving the employee). ' +
      'Submit with POST /employee-masters (or PATCH), then DELETE the draft. Up to 20 drafts per user.',
  })
  @ApiDataResponse(201, 'Draft saved', EXAMPLE_DRAFT)
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: SaveEmployeeDraftDto) {
    return this.drafts.create(user, dto);
  }

  @Put(':id')
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'Save over an existing draft' })
  @ApiDataResponse(200, 'Draft saved', EXAMPLE_DRAFT)
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeDraftDto) {
    return this.drafts.update(user, id, dto);
  }

  @Delete(':id')
  @RequirePermission('mastercreations.employee.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Discard a draft (do this after the employee is saved)' })
  @ApiResponse({ status: 204, description: 'Deleted (no body)' })
  remove(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.drafts.remove(user, id);
  }
}
