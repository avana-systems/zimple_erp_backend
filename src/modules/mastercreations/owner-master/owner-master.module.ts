import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OwnerSessionModule } from '../owner-session/owner-session.module';
import { OwnerMasterController } from './owner-master.controller';
import { OwnerMasterModel } from './owner-master.model';
import { OwnerMasterService } from './owner-master.service';

@Module({
  imports: [SequelizeModule.forFeature([OwnerMasterModel]), OwnerSessionModule],
  controllers: [OwnerMasterController],
  providers: [OwnerMasterService],
  exports: [OwnerMasterService],
})
export class OwnerMasterModule {}
