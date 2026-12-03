import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CompanyController } from './company.controller';
import { CompanyModel } from './company.model';
import { CompanyService } from './company.service';

@Module({
  imports: [SequelizeModule.forFeature([CompanyModel])],
  controllers: [CompanyController],
  providers: [CompanyService],
  exports: [CompanyService],
})
export class CompanyModule {}
