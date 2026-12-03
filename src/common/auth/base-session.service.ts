import { Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { Op, Transaction } from 'sequelize';
import { Model } from 'sequelize-typescript';
import { AuthConfig } from '../../config/auth.config';
import { hmac, randomToken, safeEqual } from '../utils/crypto.util';
import { AccessTokenPayload, AuthUser, Principal } from './auth-user.interface';
import { RequestMeta } from './request-meta';

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: 'Bearer';
  expires_in: number;
}

/** Device row shown on the "active sessions" screen. */
export interface SessionSummary {
  id: string;
  device_label: string | null;
  user_agent: string | null;
  ip_address: string | null;
  created_at: Date;
  last_used_at: Date;
  current: boolean;
}

/** Columns every *_session table shares (owner_session, employee_session). */
export interface SessionRow {
  id: string;
  business_id: string | null;
  refresh_token_hash: string;
  device_label: string | null;
  user_agent: string | null;
  ip_address: string | null;
  last_used_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
  revoke_reason: string | null;
  created_at: Date;
}

export interface NewSession {
  principalId: string;
  businessId?: string | null;
  deviceLabel?: string | null;
  meta?: RequestMeta;
}

type SessionModel = Model & SessionRow;

/**
 * Shared session/token logic for owner_session and employee_session.
 * Access tokens are short-lived JWTs bound to a session row (sid) and carry the principal (prn).
 * Refresh tokens are opaque "<prefix><sessionId>.<secret>", rotated on every use; presenting an
 * already-rotated token is treated as theft and revokes the whole session.
 */
export abstract class BaseSessionService {
  protected abstract readonly principal: Principal;
  /** Column holding the principal id: owner_id / employee_master_id. */
  protected abstract readonly principalColumn: string;
  /** Prepended to refresh tokens so /auth/refresh can route them ('' for owners, 'e.' for employees). */
  abstract readonly refreshPrefix: string;

  protected readonly logger = new Logger(this.constructor.name);

  protected constructor(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    protected readonly sessionModel: any,
    protected readonly jwt: JwtService,
    protected readonly auth: AuthConfig,
  ) {}

  ownsRefreshToken(token: string): boolean {
    return this.refreshPrefix === '' ? !token.startsWith('e.') : token.startsWith(this.refreshPrefix);
  }

  async createSession(input: NewSession, transaction?: Transaction): Promise<TokenPair> {
    const secret = randomToken();
    const session: SessionModel = await this.sessionModel.create(
      {
        id: randomUUID(),
        [this.principalColumn]: input.principalId,
        business_id: input.businessId ?? null,
        refresh_token_hash: this.hashSecret(secret),
        device_label: input.deviceLabel ?? null,
        user_agent: input.meta?.userAgent ?? null,
        ip_address: input.meta?.ip ?? null,
        expires_at: this.refreshExpiry(),
      },
      { transaction },
    );

    return this.pair(session, secret);
  }

  async refresh(refreshToken: string, meta?: RequestMeta): Promise<TokenPair> {
    const [sessionId, secret] = refreshToken.slice(this.refreshPrefix.length).split('.');
    const invalid = new UnauthorizedException({ message: 'Invalid refresh token', details: { code: 'REFRESH_INVALID' } });

    if (!sessionId || !secret || !/^[0-9a-f-]{36}$/i.test(sessionId)) throw invalid;

    const session: SessionModel | null = await this.sessionModel.findByPk(sessionId);

    if (!session || session.revoked_at || session.expires_at <= new Date()) throw invalid;

    if (!safeEqual(session.refresh_token_hash, this.hashSecret(secret))) {
      this.logger.warn(`Refresh token reuse detected for session ${session.id}; revoking`);
      await this.revoke(session.id, 'refresh_token_reuse');
      throw invalid;
    }

    return this.rotate(session, { ip_address: meta?.ip ?? session.ip_address, user_agent: meta?.userAgent ?? session.user_agent });
  }

  async isSessionActive(sessionId: string, principalId: string): Promise<boolean> {
    const count: number = await this.sessionModel.count({
      where: { id: sessionId, [this.principalColumn]: principalId, revoked_at: null, expires_at: { [Op.gt]: new Date() } },
    });

    return count === 1;
  }

  /** Active devices; `current` marks the one making the request. */
  async listFor(principalId: string, currentSessionId: string): Promise<SessionSummary[]> {
    const sessions: SessionModel[] = await this.sessionModel.findAll({
      where: { [this.principalColumn]: principalId, revoked_at: null, expires_at: { [Op.gt]: new Date() } },
      order: [['last_used_at', 'DESC']],
    });

    return sessions.map((s) => ({
      id: s.id,
      device_label: s.device_label,
      user_agent: s.user_agent,
      ip_address: s.ip_address,
      created_at: s.created_at,
      last_used_at: s.last_used_at,
      current: s.id === currentSessionId,
    }));
  }

  async revoke(sessionId: string, reason: string, principalId?: string): Promise<boolean> {
    const [affected]: [number] = await this.sessionModel.update(
      { revoked_at: new Date(), revoke_reason: reason },
      { where: { id: sessionId, revoked_at: null, ...(principalId && { [this.principalColumn]: principalId }) } },
    );

    return affected > 0;
  }

  async revokeOwn(principalId: string, sessionId: string) {
    if (!(await this.revoke(sessionId, 'revoked_by_user', principalId))) throw new NotFoundException('Session not found');

    return { message: 'Session signed out' };
  }

  async revokeAllFor(principalId: string, reason: string, exceptSessionId?: string, transaction?: Transaction): Promise<number> {
    const [affected]: [number] = await this.sessionModel.update(
      { revoked_at: new Date(), revoke_reason: reason },
      {
        where: {
          [this.principalColumn]: principalId,
          revoked_at: null,
          ...(exceptSessionId && { id: { [Op.ne]: exceptSessionId } }),
        },
        transaction,
      },
    );

    return affected;
  }

  async logout(auth: AuthUser) {
    await this.revoke(auth.sessionId, 'logout', auth.actorId);

    return { message: 'Signed out' };
  }

  async logoutAll(auth: AuthUser) {
    return { message: 'Signed out of all devices', sessions_revoked: await this.revokeAllFor(auth.actorId, 'logout_all') };
  }

  protected async rotate(
    session: SessionModel,
    changes: Partial<Pick<SessionRow, 'business_id' | 'ip_address' | 'user_agent'>>,
    transaction?: Transaction,
  ): Promise<TokenPair> {
    const secret = randomToken();

    await session.update(
      { ...changes, refresh_token_hash: this.hashSecret(secret), last_used_at: new Date(), expires_at: this.refreshExpiry() },
      { transaction },
    );

    return this.pair(session, secret);
  }

  protected async pair(session: SessionModel, secret: string): Promise<TokenPair> {
    const payload: AccessTokenPayload = {
      sub: session.get(this.principalColumn) as string,
      sid: session.id,
      prn: this.principal,
      typ: 'access',
      ...(session.business_id && { bid: session.business_id }),
    };

    return {
      access_token: await this.jwt.signAsync(payload, { expiresIn: this.auth.accessTokenTtlSec }),
      refresh_token: `${this.refreshPrefix}${session.id}.${secret}`,
      token_type: 'Bearer',
      expires_in: this.auth.accessTokenTtlSec,
    };
  }

  private hashSecret(secret: string): string {
    return hmac(secret, this.auth.encryptionKey);
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.auth.refreshTokenTtlDays * 86_400_000);
  }
}
