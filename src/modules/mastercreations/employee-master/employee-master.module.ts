import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { BusinessSubscriptionModule } from '../business-subscription/business-subscription.module';
import { EmployeeRoleScopeModule } from '../employee-role-scope/employee-role-scope.module';
import { EmployeeSessionModule } from '../employee-session/employee-session.module';
import { LocationMasterModule } from '../location-master/location-master.module';
import { LocationTypeModule } from '../location-type/location-type.module';
import { EmployeeMasterController } from './employee-master.controller';
import { EmployeeMasterModel } from './employee-master.model';
import { EmployeeMasterService } from './employee-master.service';

@Module({
  imports: [
    SequelizeModule.forFeature([EmployeeMasterModel]),
    LocationMasterModule,
    LocationTypeModule,
    EmployeeRoleScopeModule,
    EmployeeSessionModule,
    BusinessSubscriptionModule,
  ],
  controllers: [EmployeeMasterController],
  providers: [EmployeeMasterService],
  exports: [EmployeeMasterService],
})
export class EmployeeMasterModule {}
