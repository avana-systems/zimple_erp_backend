import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CurrentUser, RequirePermission } from '../../../common/auth/decorators';
import { GrantEmployeeRoleDto } from '../employee-role-scope/employee-role-scope.dto';
import { CreateEmployeeMasterDto, ExitEmployeeDto, ResetEmployeePasswordDto, UpdateEmployeeMasterDto } from './employee-master.dto';
import { EmployeeMasterService } from './employee-master.service';

/** Employee Creation page + employee lifecycle and roles. */
@ApiTags('Mastercreations · Employees')
@Controller('employee-masters')
export class EmployeeMasterController {
  constructor(private readonly employees: EmployeeMasterService) {}

  @Get()
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: 'Employees (personal/bank data hidden without the sensitive-view permission)' })
  list(@CurrentUser() user: BusinessAuthUser) {
    return this.employees.list(user);
  }

  @Get(':id')
  @RequirePermission('mastercreations.employee.view')
  @ApiOperation({ summary: 'One employee' })
  get(@CurrentUser() user: BusinessAuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.employees.getView(user, id);
  }

  @Post()
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'Create an employee with a staff login (counts against the plan user limit)' })
  create(@CurrentUser() user: BusinessAuthUser, @Body() dto: CreateEmployeeMasterDto) {
    return this.employees.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('mastercreations.employee.manage')
  @ApiOperation({ summary: 'Edit an employee; status inactive signs them out' })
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
