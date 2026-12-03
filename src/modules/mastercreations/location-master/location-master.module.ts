import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataStateModule } from '../../main/central-data-state/central-data-state.module';
import { BusinessSubscriptionModule } from '../business-subscription/business-subscription.module';
import { GstRegistrationModule } from '../gst-registration/gst-registration.module';
import { LegalEntityMasterModule } from '../legal-entity-master/legal-entity-master.module';
import { LocationTypeModule } from '../location-type/location-type.module';
import { LocationMasterController } from './location-master.controller';
import { LocationMasterModel } from './location-master.model';
import { LocationMasterService } from './location-master.service';

@Module({
  imports: [
    SequelizeModule.forFeature([LocationMasterModel]),
    LocationTypeModule,
    LegalEntityMasterModule,
    GstRegistrationModule,
    CentralDataStateModule,
    BusinessSubscriptionModule,
  ],
  controllers: [LocationMasterController],
  providers: [LocationMasterService],
  exports: [LocationMasterService],
})
export class LocationMasterModule {}
