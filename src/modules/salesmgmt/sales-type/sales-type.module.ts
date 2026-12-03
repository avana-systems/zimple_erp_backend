import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesTypeController } from './sales-type.controller';
import { SalesTypeModel } from './sales-type.model';
import { SalesTypeService } from './sales-type.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesTypeModel])],
  controllers: [SalesTypeController],
  providers: [SalesTypeService],
  exports: [SalesTypeService],
})
export class SalesTypeModule {}
