import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataStateController } from './central-data-state.controller';
import { CentralDataStateModel } from './central-data-state.model';
import { CentralDataStateService } from './central-data-state.service';

@Module({
  imports: [SequelizeModule.forFeature([CentralDataStateModel])],
  controllers: [CentralDataStateController],
  providers: [CentralDataStateService],
  exports: [CentralDataStateService],
})
export class CentralDataStateModule {}
