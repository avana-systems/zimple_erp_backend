import { Module } from '@nestjs/common';
import { SalesDocumentModule } from '../sales-document/sales-document.module';
import { SalesSettingService } from './sales-setting.service';
import { SalesSettingController } from './sales-setting.controller';

@Module({ imports: [SalesDocumentModule], controllers: [SalesSettingController], providers: [SalesSettingService] })
export class SalesSettingModule {}
