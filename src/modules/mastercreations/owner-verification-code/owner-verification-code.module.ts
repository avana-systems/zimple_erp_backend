import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { OwnerVerificationCodeService } from './owner-verification-code.service';
import { OwnerVerificationCodeModel } from './owner-verification-code.model';

@Module({
  imports: [SequelizeModule.forFeature([OwnerVerificationCodeModel])],
  providers: [OwnerVerificationCodeService],
  exports: [OwnerVerificationCodeService],
})
export class OwnerVerificationCodeModule {}
