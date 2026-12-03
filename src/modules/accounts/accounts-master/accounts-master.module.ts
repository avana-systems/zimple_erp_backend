import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataStateModule } from '../../main/central-data-state/central-data-state.module';
import { AccountsMasterController } from './accounts-master.controller';
import { AccountsMasterModel } from './accounts-master.model';
import { AccountsMasterService } from './accounts-master.service';

@Module({
  imports: [SequelizeModule.forFeature([AccountsMasterModel]), CentralDataStateModule],
  controllers: [AccountsMasterController],
  providers: [AccountsMasterService],
  exports: [AccountsMasterService],
})
export class AccountsMasterModule {}
