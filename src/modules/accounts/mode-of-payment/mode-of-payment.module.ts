import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ModeOfPaymentController } from './mode-of-payment.controller';
import { ModeOfPaymentModel } from './mode-of-payment.model';
import { ModeOfPaymentService } from './mode-of-payment.service';

@Module({
  imports: [SequelizeModule.forFeature([ModeOfPaymentModel])],
  controllers: [ModeOfPaymentController],
  providers: [ModeOfPaymentService],
  exports: [ModeOfPaymentService],
})
export class ModeOfPaymentModule {}
