import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CustomerDraftCleanupJob } from './customer-draft.cleanup';
import { CustomerDraftController } from './customer-draft.controller';
import { CustomerDraftModel } from './customer-draft.model';
import { CustomerDraftService } from './customer-draft.service';

@Module({
  imports: [SequelizeModule.forFeature([CustomerDraftModel])],
  controllers: [CustomerDraftController],
  providers: [CustomerDraftService, CustomerDraftCleanupJob],
})
export class CustomerDraftModule {}
