import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataPermissionModule } from '../../main/central-data-permission/central-data-permission.module';
import { RoleMasterController } from './role-master.controller';
import { RoleMasterModel, RolePermissionModel } from './role-master.model';
import { RoleMasterService } from './role-master.service';

@Module({
  imports: [CentralDataPermissionModule, SequelizeModule.forFeature([RoleMasterModel, RolePermissionModel])],
  controllers: [RoleMasterController],
  providers: [RoleMasterService],
  exports: [RoleMasterService],
})
export class RoleMasterModule {}
