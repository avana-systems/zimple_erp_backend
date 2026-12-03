import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemTaxMasterController } from './item-tax-master.controller';
import { ItemTaxMasterModel } from './item-tax-master.model';
import { ItemTaxMasterService } from './item-tax-master.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemTaxMasterModel])],
  controllers: [ItemTaxMasterController],
  providers: [ItemTaxMasterService],
  exports: [ItemTaxMasterService],
})
export class ItemTaxMasterModule {}
