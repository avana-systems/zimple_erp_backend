import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OwnerMasterModule } from '../owner-master/owner-master.module';
import { OwnerMfaRecoveryCodeModel } from './owner-mfa.model';
import { OwnerMfaController } from './owner-mfa.controller';
import { OwnerMfaService } from './owner-mfa.service';

@Module({
  imports: [SequelizeModule.forFeature([OwnerMfaRecoveryCodeModel]), OwnerMasterModule],
  controllers: [OwnerMfaController],
  providers: [OwnerMfaService],
  exports: [OwnerMfaService],
})
export class OwnerMfaModule {}
