import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { ItemDraftCleanupJob } from './item-draft.cleanup';
import { ItemDraftController } from './item-draft.controller';
import { ItemDraftModel } from './item-draft.model';
import { ItemDraftService } from './item-draft.service';

@Module({
  imports: [SequelizeModule.forFeature([ItemDraftModel])],
  controllers: [ItemDraftController],
  providers: [ItemDraftService, ItemDraftCleanupJob],
})
export class ItemDraftModule {}
