import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { PriceTagsPrintingModule } from '../price-tags-printing/price-tags-printing.module';
import { BarcodeLabelTemplateController } from './barcode-label-template.controller';
import { BarcodeLabelTemplateModel } from './barcode-label-template.model';
import { BarcodeLabelTemplateService } from './barcode-label-template.service';

@Module({
  imports: [SequelizeModule.forFeature([BarcodeLabelTemplateModel]), PriceTagsPrintingModule],
  controllers: [BarcodeLabelTemplateController],
  providers: [BarcodeLabelTemplateService],
})
export class BarcodeLabelTemplateModule {}
