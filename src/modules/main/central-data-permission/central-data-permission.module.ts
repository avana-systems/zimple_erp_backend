import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataPermissionController } from './central-data-permission.controller';
import { CentralDataPermissionModel } from './central-data-permission.model';
import { CentralDataPermissionService } from './central-data-permission.service';

@Module({
  imports: [SequelizeModule.forFeature([CentralDataPermissionModel])],
  controllers: [CentralDataPermissionController],
  providers: [CentralDataPermissionService],
  exports: [CentralDataPermissionService],
})
export class CentralDataPermissionModule {}
