import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { LookupController } from './lookup.controller';
import { LookupModel } from './lookup.model';
import { LookupService } from './lookup.service';

@Module({
  imports: [SequelizeModule.forFeature([LookupModel])],
  controllers: [LookupController],
  providers: [LookupService],
  exports: [LookupService],
})
export class LookupModule {}
