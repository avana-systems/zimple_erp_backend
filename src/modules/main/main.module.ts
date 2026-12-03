import { Module } from '@nestjs/common';
import { CentralDataLocationTypeModule } from './central-data-location-type/central-data-location-type.module';
import { CentralDataPermissionModule } from './central-data-permission/central-data-permission.module';
import { CentralDataPlanModule } from './central-data-plan/central-data-plan.module';
import { CentralDataStateModule } from './central-data-state/central-data-state.module';

/** Client module "main": platform-owned CentralData* tables shared by every business. */
@Module({
  imports: [CentralDataPlanModule, CentralDataPermissionModule, CentralDataStateModule, CentralDataLocationTypeModule],
  exports: [CentralDataPlanModule, CentralDataPermissionModule, CentralDataStateModule, CentralDataLocationTypeModule],
})
export class MainModule {}
