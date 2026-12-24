import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MediaModule } from '../../media/media.module';
import { EmployeeMasterModule } from '../employee-master/employee-master.module';
import { EmployeeDocumentController } from './employee-document.controller';
import { EmployeeDocumentModel } from './employee-document.model';
import { EmployeeDocumentService } from './employee-document.service';

@Module({
  imports: [SequelizeModule.forFeature([EmployeeDocumentModel]), EmployeeMasterModule, MediaModule],
  controllers: [EmployeeDocumentController],
  providers: [EmployeeDocumentService],
})
export class EmployeeDocumentModule {}
