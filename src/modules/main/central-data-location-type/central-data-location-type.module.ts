import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataLocationTypeController } from './central-data-location-type.controller';
import { CentralDataLocationTypeModel } from './central-data-location-type.model';
import { CentralDataLocationTypeService } from './central-data-location-type.service';

@Module({
  imports: [SequelizeModule.forFeature([CentralDataLocationTypeModel])],
  controllers: [CentralDataLocationTypeController],
  providers: [CentralDataLocationTypeService],
  exports: [CentralDataLocationTypeService],
})
export class CentralDataLocationTypeModule {}
