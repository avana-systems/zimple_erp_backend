import { Module } from '@nestjs/common';
import { BusinessMasterModule } from './business-master/business-master.module';
import { BusinessSubscriptionModule } from './business-subscription/business-subscription.module';
import { EmployeeDocumentModule } from './employee-document/employee-document.module';
import { EmployeeDraftModule } from './employee-draft/employee-draft.module';
import { EmployeeAuthenticationModule } from './employee-authentication/employee-authentication.module';
import { EmployeeMasterModule } from './employee-master/employee-master.module';
import { EmployeeRoleScopeModule } from './employee-role-scope/employee-role-scope.module';
import { EmployeeSessionModule } from './employee-session/employee-session.module';
import { GstRegistrationModule } from './gst-registration/gst-registration.module';
import { LegalEntityMasterModule } from './legal-entity-master/legal-entity-master.module';
import { LocationDraftModule } from './location-draft/location-draft.module';
import { LocationMasterModule } from './location-master/location-master.module';
import { LocationTypeModule } from './location-type/location-type.module';
import { OwnerAuthenticationModule } from './owner-authentication/owner-authentication.module';
import { OwnerMasterModule } from './owner-master/owner-master.module';
import { OwnerMfaModule } from './owner-mfa/owner-mfa.module';
import { OwnerSessionModule } from './owner-session/owner-session.module';
import { OwnerVerificationCodeModule } from './owner-verification-code/owner-verification-code.module';
import { RoleMasterModule } from './role-master/role-master.module';

/**
 * Client module "mastercreations": owners (login, sessions, OTP, 2FA), businesses, legal entities,
 * GST registrations, locations, employees (login, roles) and roles.
 */
@Module({
  imports: [
    // owners
    OwnerSessionModule,
    OwnerMasterModule,
    OwnerVerificationCodeModule,
    OwnerMfaModule,
    OwnerAuthenticationModule,
    // business + setup
    BusinessSubscriptionModule,
    BusinessMasterModule,
    LocationTypeModule,
    LegalEntityMasterModule,
    GstRegistrationModule,
    LocationMasterModule,
    LocationDraftModule,
    // staff
    RoleMasterModule,
    EmployeeSessionModule,
    EmployeeRoleScopeModule,
    EmployeeMasterModule,
    EmployeeAuthenticationModule,
    EmployeeDocumentModule,
    EmployeeDraftModule,
  ],
  // OwnerSessionModule + EmployeeRoleScopeModule provide the global guards' dependencies to AppModule.
  exports: [OwnerSessionModule, EmployeeRoleScopeModule, OwnerMasterModule, BusinessMasterModule],
})
export class MastercreationsModule {}
