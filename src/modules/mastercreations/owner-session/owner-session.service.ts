import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/sequelize';
import { Transaction } from 'sequelize';
import { AccessTokenPayload, MfaChallengePayload, Principal } from '../../../common/auth/auth-user.interface';
import { BaseSessionService, TokenPair } from '../../../common/auth/base-session.service';
import { AuthConfig } from '../../../config/auth.config';
import { OwnerSessionModel } from './owner-session.model';

/** Owner sessions (mastercreations.owner_session) + JWT verification and the 2FA challenge token. */
@Injectable()
export class OwnerSessionService extends BaseSessionService {
  protected readonly principal: Principal = 'owner';
  protected readonly principalColumn = 'owner_id';
  readonly refreshPrefix = '';

  constructor(
    @InjectModel(OwnerSessionModel) sessionModel: typeof OwnerSessionModel,
    jwt: JwtService,
    config: ConfigService,
  ) {
    super(sessionModel, jwt, config.getOrThrow<AuthConfig>('auth'));
  }

  /** Re-binds the session to a business (business switch / registration) and issues fresh tokens. */
  async bindBusiness(sessionId: string, businessId: string, transaction?: Transaction): Promise<TokenPair> {
    const session = await this.sessionModel.findByPk(sessionId, { transaction });

    if (!session || session.revoked_at) throw new UnauthorizedException('Session expired');

    return this.rotate(session, { business_id: businessId }, transaction);
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);

    if (payload.typ !== 'access') throw new Error('wrong token type');

    return payload;
  }

  /** Short-lived token proving the password step passed; exchanged for tokens after the 2FA code. */
  issueMfaChallenge(ownerId: string): Promise<string> {
    const payload: MfaChallengePayload = { sub: ownerId, typ: 'mfa' };

    return this.jwt.signAsync(payload, { expiresIn: this.auth.mfaChallengeTtlSec });
  }

  async verifyMfaChallenge(token: string): Promise<string> {
    try {
      const payload = await this.jwt.verifyAsync<MfaChallengePayload>(token);

      if (payload.typ !== 'mfa') throw new Error('wrong token type');

      return payload.sub;
    } catch {
      throw new UnauthorizedException({ message: '2FA challenge expired, please log in again', details: { code: 'MFA_CHALLENGE_INVALID' } });
    }
  }
}
