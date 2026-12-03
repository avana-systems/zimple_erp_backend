import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsMasterModule } from '../../accounts/accounts-master/accounts-master.module';
import { SupplierStatementController } from './supplier-statement.controller';
import { SupplierStatementReconciliationLineModel, SupplierStatementReconciliationModel } from './supplier-statement.model';
import { SupplierStatementService } from './supplier-statement.service';

@Module({
  imports: [SequelizeModule.forFeature([SupplierStatementReconciliationModel, SupplierStatementReconciliationLineModel]), AccountsMasterModule],
  controllers: [SupplierStatementController],
  providers: [SupplierStatementService],
})
export class SupplierStatementModule {}
