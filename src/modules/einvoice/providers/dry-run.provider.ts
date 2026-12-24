import { createHash } from 'crypto';
import { EinvoiceCredentials, EinvoicePayload, EinvoiceProvider, IrnCancelResult, IrnResult } from '../einvoice.interface';

const istNow = () => new Date(Date.now() + 330 * 60_000).toISOString().replace('T', ' ').slice(0, 19);
const fyOf = (ddmmyyyy: string) => {
  const [, m, y] = ddmmyyyy.split('/').map(Number);
  const start = m >= 4 ? y : y - 1;

  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};
const b64url = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

/**
 * Simulates the IRP: IRN = SHA-256(seller GSTIN + FY + doc type + doc no), as the IRP derives it; the "signed" QR is an
 * unsigned JWT ({"alg":"none"}) with the IRP's QR fields, so screens and prints can be built before NIC access exists.
 * Nothing leaves the server. Every result is logged with status dry_run.
 */
export class DryRunEinvoiceProvider implements EinvoiceProvider {
  readonly name = 'dry_run';

  async authenticate(): Promise<{ expiresAt: string }> {
    return { expiresAt: istNow() };
  }

  async generate(_c: EinvoiceCredentials, p: EinvoicePayload): Promise<IrnResult> {
    const irn = createHash('sha256').update(`${p.SellerDtls.Gstin}${fyOf(p.DocDtls.Dt)}${p.DocDtls.Typ}${p.DocDtls.No}`).digest('hex');
    const ackDt = istNow();
    const qr = {
      SellerGstin: p.SellerDtls.Gstin,
      BuyerGstin: p.BuyerDtls.Gstin,
      DocNo: p.DocDtls.No,
      DocTyp: p.DocDtls.Typ,
      DocDt: p.DocDtls.Dt,
      TotInvVal: p.ValDtls.TotInvVal,
      ItemCnt: p.ItemList.length,
      MainHsnCode: [...p.ItemList].sort((a, b) => b.AssAmt - a.AssAmt)[0]?.HsnCd ?? '',
      Irn: irn,
      IrnDt: ackDt,
      DryRun: true,
    };

    return {
      Irn: irn,
      AckNo: `DRY${Date.now()}`.slice(0, 15),
      AckDt: ackDt,
      SignedQRCode: `${b64url({ alg: 'none', typ: 'JWT' })}.${b64url({ data: JSON.stringify(qr), iss: 'DRY-RUN (not NIC)' })}.`,
    };
  }

  async cancel(_c: EinvoiceCredentials, irn: string): Promise<IrnCancelResult> {
    return { Irn: irn, CancelDate: istNow() };
  }

  async byDocument(): Promise<IrnResult> {
    throw new Error('Dry run has no IRP to look documents up in');
  }
}
