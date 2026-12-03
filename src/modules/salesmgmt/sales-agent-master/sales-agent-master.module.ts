import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { SalesAgentMasterController } from './sales-agent-master.controller';
import { SalesAgentMasterModel } from './sales-agent-master.model';
import { SalesAgentMasterService } from './sales-agent-master.service';

@Module({
  imports: [SequelizeModule.forFeature([SalesAgentMasterModel])],
  controllers: [SalesAgentMasterController],
  providers: [SalesAgentMasterService],
  exports: [SalesAgentMasterService],
})
export class SalesAgentMasterModule {}
