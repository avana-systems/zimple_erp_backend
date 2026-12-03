import { Module } from '@nestjs/common';
import { ItemMasterModule } from '../item-master/item-master.module';
import { ItemBulkController } from './item-bulk.controller';
import { ItemBulkService } from './item-bulk.service';

@Module({
  imports: [ItemMasterModule],
  controllers: [ItemBulkController],
  providers: [ItemBulkService],
  exports: [ItemBulkService],
})
export class ItemBulkModule {}
