import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { LocationDraftController } from './location-draft.controller';
import { LocationDraftModel } from './location-draft.model';
import { LocationDraftService } from './location-draft.service';

@Module({
  imports: [SequelizeModule.forFeature([LocationDraftModel])],
  controllers: [LocationDraftController],
  providers: [LocationDraftService],
})
export class LocationDraftModule {}
