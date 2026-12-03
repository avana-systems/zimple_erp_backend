import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { LocationMasterModule } from '../location-master/location-master.module';
import { RoleMasterModule } from '../role-master/role-master.module';
import { EmployeeRoleScopeModel } from './employee-role-scope.model';
import { EmployeeRoleScopeService } from './employee-role-scope.service';
import { PermissionGuard } from './permission.guard';

/** Role grants + the global PermissionGuard. Endpoints live under /employee-masters/:id/roles. */
@Module({
  imports: [SequelizeModule.forFeature([EmployeeRoleScopeModel]), RoleMasterModule, LocationMasterModule],
  providers: [EmployeeRoleScopeService, PermissionGuard],
  exports: [EmployeeRoleScopeService, PermissionGuard],
})
export class EmployeeRoleScopeModule {}
