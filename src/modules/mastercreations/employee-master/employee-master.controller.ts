import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { GrantEmployeeRoleDto } from '../employee-role-scope/employee-role-scope.dto';
import { ApiDataResponse, ApiErrorResponse } from '../../../common/decorators/api-envelope.decorator';
import {
  CreateEmployeeMasterDto,
  EmployeeQueryDto,
  ExitEmployeeDto,
  ResetEmployeePasswordDto,
  UpdateEmployeeMasterDto,
  UsernameCheckDto,
} from './employee-master.dto';
import { EmployeeMasterService } from './employee-master.service';

/** Employee Creation page + employee lifecycle and roles. */
@ApiTags('Mastercreations · Employees')
@Controller('employee-masters')
export class EmployeeMasterController {
  constructor(private readonly employees: EmployeeMasterService) {}

  @Get()
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({
    summary: 'Employee Directory ("Filter employees…"): initials, name, "Designation • Branch"; personal/bank data hidden without the sensitive-view permission',
  })
  @ApiDataResponse(200, 'Employees, by code', [
    {
      id: 'e1…',
      employee_master_code: 1,
      first_name: 'Rahul',
      last_name: 'Sharma',
      full_name: 'Rahul Sharma',
      initials: 'RS',
      designation: 'Store Manager',
      location_master_id: 'l1…',
      location_name: 'Mumbai HQ',
      list_subtitle: 'Store Manager • Mumbai HQ',
      mobile: '+919876543210',
      whatsapp: '+919876543210',
      is_whatsapp_same: true,
      is_current_address_same: true,
      username: 'rahul.sharma',
      status: 'active',
      reporting_to_name: null,
      bank_details_complete: false,
      bank_details_missing: ['bank_acc_num', 'bank_ifsc_code'],
      sensitive_hidden: false,
    },
  ])
  list(@CurrentUser() user: BusinessAuthUser, @Query() query: EmployeeQueryDto) {
    return this.employees.list(user, query);
  }

  @Get('summary')
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: '"6 active staff": counts by status' })
  @ApiDataResponse(200, 'Counts; bank_details_pending = non-exited staff still missing bank details', { total: 7, active: 6, inactive: 0, exited: 1, bank_details_pending: 2 })
  summary(@CurrentUser() user: BusinessAuthUser) {
    return this.employees.summary(user.businessId);
  }

  @Get('username-check')
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'Username field: is it free in this business (any case)? Suggests a free one when taken' })
  @ApiDataResponse(200, 'Check', { username: 'rahul.sharma', valid: true, available: false, suggestion: 'rahul.sharma1' })
  checkUsername(@CurrentUser() user: BusinessAuthUser, @Query() query: UsernameCheckDto) {
    return this.employees.checkUsername(user.businessId, query);
  }

  @Get(':id')
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: 'Edit Employee: the employee with branch and manager names (bank account shows only the last 4 digits)' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.getView(user, id);
  }

  @Post()
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({
    summary: '"Save Employee": create an employee with a staff login (counts against the plan user limit)',
    description:
      'Required as on the screen: first/last name, mobile, email, date of birth, gender, permanent address, city, PIN, current address ' +
      '(or is_current_address_same), branch, username, password. Bank details are optional for now: the response and the directory flag ' +
      'missing ones (bank_details_complete / bank_details_missing; filter with ?bank_details_complete=false). Upload KYC files afterwards to /employee-masters/:id/documents.',
  })
  @ApiErrorResponse(400, ['PHONE_INVALID', 'DOB_INVALID', 'EMPLOYEE_TOO_YOUNG', 'CURRENT_ADDRESS_REQUIRED', 'INACTIVE_REFERENCE', 'LOCATION_EMPLOYEE_LIMIT'], {
    message: 'Employees must be at least 14 years old',
    details: { code: 'EMPLOYEE_TOO_YOUNG', field: 'date_of_birth' },
  })
  @ApiErrorResponse(403, ['PLAN_LIMIT_REACHED'], { message: 'Your plan allows 5 users. Upgrade to add more.', details: { code: 'PLAN_LIMIT_REACHED' } })
  @ApiErrorResponse(409, ['USERNAME_TAKEN'], {
    message: 'Username rahul.sharma is already used by Rahul Sharma',
    details: { code: 'USERNAME_TAKEN', field: 'username', suggestion: 'rahul.sharma1' },
  })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateEmployeeMasterDto) {
    return this.employees.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({
    summary: '"Save Employee" on an edit: any subset of fields; status inactive signs them out',
    description: 'Username and password are not edited here: the password goes through POST /:id/reset-password.',
  })
  update(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateEmployeeMasterDto) {
    return this.employees.update(user, id, dto);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: "Set a new password for an employee; signs out all their devices" })
  resetPassword(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResetEmployeePasswordDto) {
    return this.employees.resetPassword(user, id, dto);
  }

  @Post(':id/exit')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'Mark an employee as exited: roles ended, sessions revoked' })
  exit(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ExitEmployeeDto) {
    return this.employees.exit(user, id, dto);
  }

  @Get(':id/roles')
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: "An employee's role grants (current and past)" })
  roles(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.listRoles(user, id);
  }

  @Post(':id/roles')
  @RequirePermission('mastercreations.role.manage')
  @ApiOperation({ summary: 'Grant a role, optionally at one location or until a date' })
  grantRole(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: GrantEmployeeRoleDto) {
    return this.employees.grantRole(user, id, dto);
  }

  @Delete(':id/roles/:scopeId')
  @RequirePermission('mastercreations.role.manage')
  @ApiOperation({ summary: 'Remove a role grant' })
  revokeRole(
    @CurrentUser() user: BusinessAuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('scopeId', ParseUUIDPipe) scopeId: string,
  ) {
    return this.employees.revokeRole(user, id, scopeId);
  }
}
