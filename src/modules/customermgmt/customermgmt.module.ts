import { Module } from '@nestjs/common';
import { CustomerMasterModule } from './customer-master/customer-master.module';

/** Client module `customermgmt`: customers. */
@Module({
  imports: [CustomerMasterModule],
  exports: [CustomerMasterModule],
})
export class CustomermgmtModule {}
