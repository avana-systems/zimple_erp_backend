import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

/** LokaERP Dashboard: read-only KPIs over sales, purchase, stock and GST registers (raw SQL, no models of its own). */
@Module({
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
