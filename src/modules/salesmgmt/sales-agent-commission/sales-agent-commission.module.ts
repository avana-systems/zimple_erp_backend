import { Module } from '@nestjs/common';
import { SalesAgentCommissionService } from './sales-agent-commission.service';
import { SalesAgentCommissionController } from './sales-agent-commission.controller';

@Module({ controllers: [SalesAgentCommissionController], providers: [SalesAgentCommissionService] })
export class SalesAgentCommissionModule {}
