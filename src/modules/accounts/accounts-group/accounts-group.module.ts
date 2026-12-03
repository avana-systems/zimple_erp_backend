import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { AccountsGroupController } from './accounts-group.controller';
import { AccountsGroupModel } from './accounts-group.model';
import { AccountsGroupService } from './accounts-group.service';

@Module({
  imports: [SequelizeModule.forFeature([AccountsGroupModel])],
  controllers: [AccountsGroupController],
  providers: [AccountsGroupService],
  exports: [AccountsGroupService],
})
export class AccountsGroupModule {}
