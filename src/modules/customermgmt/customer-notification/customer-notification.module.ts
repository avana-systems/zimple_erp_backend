import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerNotificationController } from './customer-notification.controller';
import { CustomerNotificationLogModel } from './customer-notification.model';
import { CustomerNotificationService } from './customer-notification.service';

@Module({
  imports: [SequelizeModule.forFeature([CustomerNotificationLogModel])],
  controllers: [CustomerNotificationController],
  providers: [CustomerNotificationService],
  exports: [CustomerNotificationService],
})
export class CustomerNotificationModule {}
