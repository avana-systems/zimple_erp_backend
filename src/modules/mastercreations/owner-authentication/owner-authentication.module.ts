import { Module } from '@nestjs/common';
import { BusinessMasterModule } from '../business-master/business-master.module';
import { OwnerMasterModule } from '../owner-master/owner-master.module';
import { OwnerMfaModule } from '../owner-mfa/owner-mfa.module';
import { OwnerVerificationCodeModule } from '../owner-verification-code/owner-verification-code.module';
import { OwnerSessionModule } from '../owner-session/owner-session.module';
import { OwnerAuthenticationController } from './owner-authentication.controller';
import { OwnerAuthenticationService } from './owner-authentication.service';

@Module({
  imports: [OwnerMasterModule, BusinessMasterModule, OwnerVerificationCodeModule, OwnerSessionModule, OwnerMfaModule],
  controllers: [OwnerAuthenticationController],
  providers: [OwnerAuthenticationService],
})
export class OwnerAuthenticationModule {}
