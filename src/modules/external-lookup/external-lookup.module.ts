import { Global, Module } from '@nestjs/common';
import { ExternalLookupController } from './external-lookup.controller';
import { GST_PORTAL_PROVIDER, GSTR2B_PROVIDER, PINCODE_PROVIDER } from './external-lookup.interface';
import { ExternalLookupService } from './external-lookup.service';
import { UnconfiguredGstPortalProvider, UnconfiguredGstr2bProvider, UnconfiguredPincodeProvider } from './unconfigured.providers';

/** Pincode, GST-portal and GSTR-2B lookups. Bind real providers here (useClass) when an API is chosen. */
@Global()
@Module({
  controllers: [ExternalLookupController],
  providers: [
    { provide: PINCODE_PROVIDER, useClass: UnconfiguredPincodeProvider },
    { provide: GST_PORTAL_PROVIDER, useClass: UnconfiguredGstPortalProvider },
    { provide: GSTR2B_PROVIDER, useClass: UnconfiguredGstr2bProvider },
    ExternalLookupService,
  ],
  exports: [ExternalLookupService, GSTR2B_PROVIDER],
})
export class ExternalLookupModule {}
