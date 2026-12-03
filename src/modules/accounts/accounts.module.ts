import { Module } from '@nestjs/common';
import { AccountsDefaultsSeeder } from './accounts-defaults.seeder';
import { AccountsGroupModule } from './accounts-group/accounts-group.module';
import { AccountsMasterModule } from './accounts-master/accounts-master.module';
import { FinancialYearModule } from './financial-year/financial-year.module';
import { NatureOfGroupModule } from './nature-of-group/nature-of-group.module';

/** Client module "accounts": financial years, natures, account groups and ledger accounts (suppliers). */
@Module({
  imports: [FinancialYearModule, NatureOfGroupModule, AccountsGroupModule, AccountsMasterModule],
  providers: [AccountsDefaultsSeeder],
  exports: [FinancialYearModule, AccountsMasterModule],
})
export class AccountsModule {}
