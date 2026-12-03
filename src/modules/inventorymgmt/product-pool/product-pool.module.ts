import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemBulkModule } from '../item-bulk/item-bulk.module';
import { ProductPoolController } from './product-pool.controller';
import { ProductPoolModel } from './product-pool.model';
import { ProductPoolService } from './product-pool.service';

@Module({
  imports: [SequelizeModule.forFeature([ProductPoolModel]), ItemBulkModule],
  controllers: [ProductPoolController],
  providers: [ProductPoolService],
})
export class ProductPoolModule {}
