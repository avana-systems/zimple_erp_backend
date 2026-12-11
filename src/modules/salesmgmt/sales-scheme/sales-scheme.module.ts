import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesSchemeController } from './sales-scheme.controller';
import { SalesCouponModel, SalesSchemeModel, SalesSchemeTargetModel } from './sales-scheme.model';
import { SalesSchemeService } from './sales-scheme.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesSchemeModel, SalesSchemeTargetModel, SalesCouponModel])],
  controllers: [SalesSchemeController],
  providers: [SalesSchemeService],
  exports: [SalesSchemeService],
})
export class SalesSchemeModule {}
