import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemMasterModule } from '../item-master/item-master.module';
import { ItemClubController } from './item-club.controller';
import { ItemClubMemberModel } from './item-club.model';
import { ItemClubService } from './item-club.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemClubMemberModel]), ItemMasterModule],
  controllers: [ItemClubController],
  providers: [ItemClubService],
})
export class ItemClubModule {}
