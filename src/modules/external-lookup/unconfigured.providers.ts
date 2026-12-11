import { Injectable } from '@nestjs/common';
import { Gstr2bInvoice, Gstr2bProvider, GstPortalProvider, PincodeDetails, PincodeProvider, TaxpayerDetails } from './external-lookup.interface';

/** Default until a pincode API is connected: every lookup reports "not configured". */
@Injectable()
export class UnconfiguredPincodeProvider implements PincodeProvider {
  readonly name = 'none';
  readonly configured = false;

  async lookup(): Promise<PincodeDetails | null> {
    return null;
  }
}

/** Default until a GST Suvidha Provider is connected: every lookup reports "not configured". */
@Injectable()
export class UnconfiguredGstPortalProvider implements GstPortalProvider {
  readonly name = 'none';
  readonly configured = false;

  async lookup(): Promise<TaxpayerDetails | null> {
    return null;
  }
}

/** Default until a GST Suvidha Provider with GSTR-2B access is connected: bills are reconciled by hand (itc-status). */
@Injectable()
export class UnconfiguredGstr2bProvider implements Gstr2bProvider {
  readonly name = 'none';
  readonly configured = false;

  async findInvoice(): Promise<Gstr2bInvoice | null> {
    return null;
  }
}
