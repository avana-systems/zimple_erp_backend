import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { CentralDataLocationTypeModule } from '../../main/central-data-location-type/central-data-location-type.module';
import { LocationTypeController } from './location-type.controller';
import { LocationTypeModel } from './location-type.model';
import { LocationTypeService } from './location-type.service';

@Module({
  imports: [SequelizeModule.forFeature([LocationTypeModel]), CentralDataLocationTypeModule],
  controllers: [LocationTypeController],
  providers: [LocationTypeService],
  exports: [LocationTypeService],
})
export class LocationTypeModule {}
