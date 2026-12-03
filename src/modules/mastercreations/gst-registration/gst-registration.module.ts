import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataStateModule } from '../../main/central-data-state/central-data-state.module';
import { LegalEntityMasterModule } from '../legal-entity-master/legal-entity-master.module';
import { GstRegistrationController } from './gst-registration.controller';
import { GstRegistrationModel } from './gst-registration.model';
import { GstRegistrationService } from './gst-registration.service';

@Module({
  imports: [SequelizeModule.forFeature([GstRegistrationModel]), LegalEntityMasterModule, CentralDataStateModule],
  controllers: [GstRegistrationController],
  providers: [GstRegistrationService],
  exports: [GstRegistrationService],
})
export class GstRegistrationModule {}
