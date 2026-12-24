import { Module } from '@nestjs/common';
import { StockRegisterModule } from '../inventorymgmt/stock-register/stock-register.module';
import { SalesRegisterModule } from '../salesmgmt/sales-register/sales-register.module';
import { AppShellController } from './app-shell.controller';

/** Cross-screen app-shell reads (header / footer strip). */
@Module({
  imports: [StockRegisterModule, SalesRegisterModule],
  controllers: [AppShellController],
})
export class AppShellModule {}
