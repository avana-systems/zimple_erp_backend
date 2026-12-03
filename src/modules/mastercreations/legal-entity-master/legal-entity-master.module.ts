import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { BusinessSubscriptionModule } from '../business-subscription/business-subscription.module';
import { LegalEntityMasterController } from './legal-entity-master.controller';
import { LegalEntityMasterModel } from './legal-entity-master.model';
import { LegalEntityMasterService } from './legal-entity-master.service';

@Module({
  imports: [SequelizeModule.forFeature([LegalEntityMasterModel]), BusinessSubscriptionModule],
  controllers: [LegalEntityMasterController],
  providers: [LegalEntityMasterService],
  exports: [LegalEntityMasterService],
})
export class LegalEntityMasterModule {}
