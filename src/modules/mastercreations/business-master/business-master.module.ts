import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { FinancialYearModule } from '../../accounts/financial-year/financial-year.module';
import { CentralDataPlanModule } from '../../main/central-data-plan/central-data-plan.module';
import { CentralDataStateModule } from '../../main/central-data-state/central-data-state.module';
import { BusinessSubscriptionModule } from '../business-subscription/business-subscription.module';
import { EmployeeMasterModule } from '../employee-master/employee-master.module';
import { GstRegistrationModule } from '../gst-registration/gst-registration.module';
import { LegalEntityMasterModule } from '../legal-entity-master/legal-entity-master.module';
import { LocationMasterModule } from '../location-master/location-master.module';
import { LocationTypeModule } from '../location-type/location-type.module';
import { OwnerMasterModule } from '../owner-master/owner-master.module';
import { OwnerSessionModule } from '../owner-session/owner-session.module';
import { BusinessMasterController } from './business-master.controller';
import { BusinessMasterModel } from './business-master.model';
import { BusinessMasterService } from './business-master.service';

@Module({
  imports: [
    SequelizeModule.forFeature([BusinessMasterModel]),
    OwnerMasterModule,
    OwnerSessionModule,
    CentralDataPlanModule,
    CentralDataStateModule,
    BusinessSubscriptionModule,
    // setup wizard steps
    LocationTypeModule,
    LegalEntityMasterModule,
    GstRegistrationModule,
    LocationMasterModule,
    FinancialYearModule,
    EmployeeMasterModule,
  ],
  controllers: [BusinessMasterController],
  providers: [BusinessMasterService],
  exports: [BusinessMasterService],
})
export class BusinessMasterModule {}
