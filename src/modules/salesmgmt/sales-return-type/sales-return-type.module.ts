import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesReturnTypeController } from './sales-return-type.controller';
import { SalesReturnTypeModel } from './sales-return-type.model';
import { SalesReturnTypeService } from './sales-return-type.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesReturnTypeModel])],
  controllers: [SalesReturnTypeController],
  providers: [SalesReturnTypeService],
  exports: [SalesReturnTypeService],
})
export class SalesReturnTypeModule {}
