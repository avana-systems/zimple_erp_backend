import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PurchaseFormulaController } from './purchase-formula.controller';
import { PurchaseFormulaModel } from './purchase-formula.model';
import { PurchaseFormulaService } from './purchase-formula.service';

@Module({
  imports: [SequelizeModule.forFeature([PurchaseFormulaModel])],
  controllers: [PurchaseFormulaController],
  providers: [PurchaseFormulaService],
})
export class PurchaseFormulaModule {}
