import { Module } from '@nestjs/common';
import { BusinessMasterModule } from '../business-master/business-master.module';
import { EmployeeMasterModule } from '../employee-master/employee-master.module';
import { EmployeeRoleScopeModule } from '../employee-role-scope/employee-role-scope.module';
import { EmployeeSessionModule } from '../employee-session/employee-session.module';
import { EmployeeAuthenticationController } from './employee-authentication.controller';
import { EmployeeAuthenticationService } from './employee-authentication.service';

@Module({
  imports: [BusinessMasterModule, EmployeeMasterModule, EmployeeRoleScopeModule, EmployeeSessionModule],
  controllers: [EmployeeAuthenticationController],
  providers: [EmployeeAuthenticationService],
})
export class EmployeeAuthenticationModule {}
