import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerMasterController } from './customer-master.controller';
import { CustomerMasterModel } from './customer-master.model';
import { CustomerMasterService } from './customer-master.service';

@Module({
  imports: [SequelizeModule.forFeature([CustomerMasterModel])],
  controllers: [CustomerMasterController],
  providers: [CustomerMasterService],
  exports: [CustomerMasterService],
})
export class CustomerMasterModule {}
