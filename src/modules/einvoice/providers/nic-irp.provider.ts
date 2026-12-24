import { Logger } from '@nestjs/common';
import { constants, createCipheriv, createDecipheriv, publicEncrypt, randomBytes } from 'crypto';
import { NicIrpConfig } from '../../../config/einvoice.config';
import { EinvoiceCredentials, EinvoicePayload, EinvoiceProvider, IrnCancelResult, IrnResult, IrpError } from '../einvoice.interface';

interface Session {
  token: string;
  sek: Buffer;
  /** epoch ms */
  expiresAt: number;
}

interface NicResponse {
  Status: number | string;
  Data?: unknown;
  ErrorDetails?: { ErrorCode: string; ErrorMessage: string }[] | null;
  InfoDtls?: { InfCd: string; Desc: unknown }[] | null;
}

/** Codes after which a fresh login is worth one retry (invalid / expired token or session key). */
const AUTH_ERRORS = new Set(['1005', '1004', '1006']);
const REFRESH_BEFORE_MS = 10 * 60_000;

const aesEcb = (key: Buffer, data: Buffer, decrypt = false) => {
  const c = decrypt ? createDecipheriv('aes-256-ecb', key, null) : createCipheriv('aes-256-ecb', key, null);

  return Buffer.concat([c.update(data), c.final()]);
};

/**
 * NIC IRP API (v1.04 auth, v1.03 e-invoice): login per GSTIN with the RSA-encrypted app key, then every payload is
 * AES-256-ECB encrypted with the session key (SEK) the login returns. Sessions are cached per GSTIN until 10 minutes
 * before expiry. Works with NIC directly (whitelisted IP) or a GSP that exposes the same API.
 */
export class NicIrpEinvoiceProvider implements EinvoiceProvider {
  readonly name = 'nic';
  private readonly logger = new Logger(NicIrpEinvoiceProvider.name);
  private readonly sessions = new Map<string, Session>();

  constructor(private readonly cfg: NicIrpConfig) {}

  async authenticate(c: EinvoiceCredentials): Promise<{ expiresAt: string }> {
    const s = await this.session(c, true);

    return { expiresAt: new Date(s.expiresAt).toISOString() };
  }

  generate(c: EinvoiceCredentials, payload: EinvoicePayload): Promise<IrnResult> {
    return this.call<IrnResult>(c, 'POST', this.cfg.generatePath, payload);
  }

  cancel(c: EinvoiceCredentials, irn: string, reason: string, remark: string): Promise<IrnCancelResult> {
    return this.call<IrnCancelResult>(c, 'POST', this.cfg.cancelPath, { Irn: irn, CnlRsn: reason, CnlRem: remark.slice(0, 100) });
  }

  byDocument(c: EinvoiceCredentials, docType: string, docNo: string, docDate: string): Promise<IrnResult> {
    const q = new URLSearchParams({ doctype: docType, docnum: docNo, docdate: docDate });

    return this.call<IrnResult>(c, 'GET', `${this.cfg.byDocPath}?${q.toString()}`);
  }

  // ---------------------------------------------------------------- internals

  private async call<T>(c: EinvoiceCredentials, method: 'GET' | 'POST', path: string, body?: unknown, retried = false): Promise<T> {
    const s = await this.session(c);
    const res = await this.http(method, path, { ...this.baseHeaders(c.gstin), user_name: c.username, AuthToken: s.token }, body && {
      Data: aesEcb(s.sek, Buffer.from(JSON.stringify(body))).toString('base64'),
    });

    if (String(res.Status) === '1') {
      const data = typeof res.Data === 'string' ? JSON.parse(aesEcb(s.sek, Buffer.from(res.Data, 'base64'), true).toString('utf8')) : res.Data;

      return data as T;
    }

    const codes = (res.ErrorDetails ?? []).map((e) => String(e.ErrorCode));

    if (!retried && codes.some((code) => AUTH_ERRORS.has(code))) {
      this.sessions.delete(c.gstin);

      return this.call<T>(c, method, path, body, true);
    }

    throw this.error(res);
  }

  private async session(c: EinvoiceCredentials, force = false): Promise<Session> {
    const cached = this.sessions.get(c.gstin);

    if (!force && cached && cached.expiresAt - REFRESH_BEFORE_MS > Date.now()) return cached;

    const appKey = randomBytes(32);
    const login = Buffer.from(JSON.stringify({ UserName: c.username, Password: c.password, AppKey: appKey.toString('base64'), ForceRefreshAccessToken: force }));
    const data = publicEncrypt({ key: this.cfg.publicKey, padding: constants.RSA_PKCS1_PADDING }, Buffer.from(login.toString('base64'))).toString('base64');
    const res = await this.http('POST', this.cfg.authPath, { ...this.baseHeaders(c.gstin), user_name: c.username }, { Data: data });

    if (String(res.Status) !== '1') throw this.error(res);

    const d = res.Data as { AuthToken: string; Sek: string; TokenExpiry: string };
    const session: Session = {
      token: d.AuthToken,
      sek: aesEcb(appKey, Buffer.from(d.Sek, 'base64'), true),
      // TokenExpiry is IST "yyyy-MM-dd HH:mm:ss".
      expiresAt: Date.parse(`${d.TokenExpiry.replace(' ', 'T')}+05:30`) || Date.now() + 5 * 3600_000,
    };

    this.sessions.set(c.gstin, session);

    return session;
  }

  private baseHeaders(gstin: string) {
    return { client_id: this.cfg.clientId, client_secret: this.cfg.clientSecret, Gstin: gstin };
  }

  private async http(method: 'GET' | 'POST', path: string, headers: Record<string, string>, body?: unknown): Promise<NicResponse> {
    let res: Response;

    try {
      res = await fetch(`${this.cfg.baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...headers },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
    } catch (err) {
      throw new IrpError(`IRP not reachable: ${(err as Error).message}`, ['NETWORK'], null);
    }

    const text = await res.text();

    try {
      return JSON.parse(text) as NicResponse;
    } catch {
      this.logger.warn(`IRP ${method} ${path} → HTTP ${res.status}: ${text.slice(0, 300)}`);
      throw new IrpError(`IRP answered HTTP ${res.status}`, [`HTTP_${res.status}`], text.slice(0, 2000));
    }
  }

  private error(res: NicResponse): IrpError {
    const details = res.ErrorDetails ?? [];
    const message = details.map((e) => `${e.ErrorCode}: ${e.ErrorMessage}`).join('; ') || 'IRP rejected the request';
    const dup = (res.InfoDtls ?? []).find((i) => i.InfCd === 'DUPIRN');

    return new IrpError(message, details.map((e) => String(e.ErrorCode)), res, dup?.Desc as IrpError['existing']);
  }
}
