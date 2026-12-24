import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { EmployeeDraftController } from './employee-draft.controller';
import { EmployeeDraftModel } from './employee-draft.model';
import { EmployeeDraftService } from './employee-draft.service';

@Module({
  imports: [SequelizeModule.forFeature([EmployeeDraftModel])],
  controllers: [EmployeeDraftController],
  providers: [EmployeeDraftService],
})
export class EmployeeDraftModule {}
