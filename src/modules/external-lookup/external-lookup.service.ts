import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { parseGstinOrUin } from '../../common/utils/gst.util';
import {
  GST_PORTAL_PROVIDER,
  GstPortalProvider,
  LookupResult,
  PINCODE_PROVIDER,
  PincodeDetails,
  PincodeProvider,
  TaxpayerDetails,
} from './external-lookup.interface';

/**
 * Pincode and GST-portal lookups behind swappable providers. A provider failure never fails the caller's form:
 * it comes back as details = null and is logged.
 */
@Injectable()
export class ExternalLookupService {
  private readonly logger = new Logger(ExternalLookupService.name);

  constructor(
    @Inject(PINCODE_PROVIDER) private readonly pincodes: PincodeProvider,
    @Inject(GST_PORTAL_PROVIDER) private readonly gstPortal: GstPortalProvider,
  ) {}

  async pincode(pincode: string): Promise<LookupResult<PincodeDetails>> {
    if (!/^[1-9]\d{5}$/.test(pincode)) {
      throw new BadRequestException({ message: 'Pincode must be 6 digits', details: { code: 'PINCODE_INVALID', field: 'pincode' } });
    }

    return this.run(this.pincodes, () => this.pincodes.lookup(pincode));
  }

  /** Taxpayer details for an already-validated GSTIN (UINs are looked up too when the provider supports them). */
  async taxpayer(gstin: string): Promise<LookupResult<TaxpayerDetails>> {
    if (!parseGstinOrUin(gstin)) throw new BadRequestException({ message: 'Invalid GSTIN / UIN', details: { code: 'GSTIN_INVALID', field: 'gstin' } });

    return this.run(this.gstPortal, () => this.gstPortal.lookup(gstin.trim().toUpperCase()));
  }

  private async run<T>(provider: { name: string; configured: boolean }, call: () => Promise<T | null>): Promise<LookupResult<T>> {
    if (!provider.configured) return { configured: false, provider: provider.name, details: null };

    try {
      return { configured: true, provider: provider.name, details: await call() };
    } catch (err) {
      this.logger.warn(`${provider.name} lookup failed: ${err instanceof Error ? err.message : String(err)}`);

      return { configured: true, provider: provider.name, details: null };
    }
  }
}
