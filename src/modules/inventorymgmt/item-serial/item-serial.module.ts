import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemSerialController } from './item-serial.controller';
import { ItemSerialModel } from './item-serial.model';
import { ItemSerialService } from './item-serial.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemSerialModel])],
  controllers: [ItemSerialController],
  providers: [ItemSerialService],
})
export class ItemSerialModule {}
