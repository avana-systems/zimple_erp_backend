import { readFileSync } from 'fs';
import { registerAs } from '@nestjs/config';

/**
 * NIC IRP (e-invoice) API. Sandbox: https://einv-apisandbox.nic.in · production: https://einvoice1.gst.gov.in (direct API users)
 * or a GSP's NIC-compatible endpoint. Paths differ slightly between API versions and GSPs, so each is configurable.
 */
export interface NicIrpConfig {
  baseUrl: string;
  /** API client issued by NIC (direct integrators) or the GSP. */
  clientId: string;
  clientSecret: string;
  /** NIC public key (PEM) used to RSA-encrypt the auth request. */
  publicKey: string;
  authPath: string;
  generatePath: string;
  cancelPath: string;
  /** GET by document: ?doctype=&docnum=&docdate=dd/mm/yyyy appended. */
  byDocPath: string;
  timeoutMs: number;
}

export interface EinvoiceConfig {
  /** "nic" sends to the IRP; "dry_run" (default while NIC credentials are missing) builds and validates the JSON and simulates an IRN. */
  provider: 'nic' | 'dry_run';
  nic: NicIrpConfig;
  /** Scheduler retries pending / failed documents (needs SCHEDULER_ENABLED too). */
  autoGenerate: boolean;
  /** Most documents one scheduler run sends. */
  batchSize: number;
}

const readKey = (): string => {
  if (process.env.EINVOICE_NIC_PUBLIC_KEY) return process.env.EINVOICE_NIC_PUBLIC_KEY.replace(/\\n/g, '\n');
  if (process.env.EINVOICE_NIC_PUBLIC_KEY_FILE) return readFileSync(process.env.EINVOICE_NIC_PUBLIC_KEY_FILE, 'utf8');

  return '';
};

export default registerAs('einvoice', (): EinvoiceConfig => {
  const nic: NicIrpConfig = {
    baseUrl: (process.env.EINVOICE_NIC_BASE_URL ?? 'https://einv-apisandbox.nic.in').replace(/\/+$/, ''),
    clientId: process.env.EINVOICE_NIC_CLIENT_ID ?? '',
    clientSecret: process.env.EINVOICE_NIC_CLIENT_SECRET ?? '',
    publicKey: readKey(),
    authPath: process.env.EINVOICE_NIC_AUTH_PATH ?? '/eivital/v1.04/auth',
    generatePath: process.env.EINVOICE_NIC_GENERATE_PATH ?? '/eicore/v1.03/Invoice',
    cancelPath: process.env.EINVOICE_NIC_CANCEL_PATH ?? '/eicore/v1.03/Invoice/Cancel',
    byDocPath: process.env.EINVOICE_NIC_BY_DOC_PATH ?? '/eicore/v1.03/Invoice/irnbydocdetails',
    timeoutMs: parseInt(process.env.EINVOICE_NIC_TIMEOUT_MS ?? '20000', 10),
  };
  const ready = !!(nic.clientId && nic.clientSecret && nic.publicKey);
  const requested = (process.env.EINVOICE_PROVIDER ?? (ready ? 'nic' : 'dry_run')).toLowerCase();

  return {
    provider: requested === 'nic' && ready ? 'nic' : 'dry_run',
    nic,
    autoGenerate: (process.env.EINVOICE_AUTO_GENERATE ?? 'false').toLowerCase() === 'true',
    batchSize: parseInt(process.env.EINVOICE_BATCH_SIZE ?? '50', 10),
  };
});
