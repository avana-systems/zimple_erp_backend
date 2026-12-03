import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CounterMasterController } from './counter-master.controller';
import { CounterMasterModel } from './counter-master.model';
import { CounterMasterService } from './counter-master.service';

@Module({
  imports: [SequelizeModule.forFeature([CounterMasterModel])],
  controllers: [CounterMasterController],
  providers: [CounterMasterService],
  exports: [CounterMasterService],
})
export class CounterMasterModule {}
