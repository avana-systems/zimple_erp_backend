import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { LegalEntityMasterModule } from '../../mastercreations/legal-entity-master/legal-entity-master.module';
import { FinancialYearController } from './financial-year.controller';
import { FinancialPeriodModel, FinancialYearModel } from './financial-year.model';
import { FinancialYearService } from './financial-year.service';

@Module({
  imports: [SequelizeModule.forFeature([FinancialYearModel, FinancialPeriodModel]), LegalEntityMasterModule],
  controllers: [FinancialYearController],
  providers: [FinancialYearService],
  exports: [FinancialYearService],
})
export class FinancialYearModule {}
