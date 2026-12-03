import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { BinLocationController } from './bin-location.controller';
import { BinLocationModel } from './bin-location.model';
import { BinLocationService } from './bin-location.service';

@Module({
  imports: [SequelizeModule.forFeature([BinLocationModel])],
  controllers: [BinLocationController],
  providers: [BinLocationService],
  exports: [BinLocationService],
})
export class BinLocationModule {}
