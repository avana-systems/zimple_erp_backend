import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AuthUser } from '../../../common/auth/auth-user.interface';
import { EMPLOYEE_ALLOWED_KEY, IS_PUBLIC_KEY } from '../../../common/auth/decorators';
import { EmployeeSessionService } from '../employee-session/employee-session.service';
import { OwnerSessionService } from './owner-session.service';

/**
 * Global guard: every route needs a valid Bearer access token unless marked @Public().
 * Owner and employee tokens are both accepted; employee tokens only reach routes marked
 * @EmployeeAllowed() or @RequirePermission(). The session row is checked on every request, so
 * logout / exit / "sign out other devices" take effect immediately.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly ownerSessions: OwnerSessionService,
    private readonly employeeSessions: EmployeeSessionService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    const unauthorized = new UnauthorizedException({ message: 'Authentication required', details: { code: 'UNAUTHENTICATED' } });

    if (scheme !== 'Bearer' || !token) throw unauthorized;

    let payload: Awaited<ReturnType<OwnerSessionService['verifyAccessToken']>>;

    try {
      payload = await this.ownerSessions.verifyAccessToken(token);
    } catch {
      throw unauthorized;
    }

    const isEmployee = payload.prn === 'employee';
    const store = isEmployee ? this.employeeSessions : this.ownerSessions;

    // Outside the try on purpose: a database error here is not "logged out". It must reach the exception filter
    // (503 / 500) so the POS retries instead of dropping the cashier to the login screen mid-bill.
    if (!(await store.isSessionActive(payload.sid, payload.sub))) throw unauthorized;

    const user: AuthUser = {
      principal: isEmployee ? 'employee' : 'owner',
      ownerId: isEmployee ? null : payload.sub,
      employeeId: isEmployee ? payload.sub : null,
      actorId: payload.sub,
      sessionId: payload.sid,
      businessId: payload.bid ?? null,
    };

    if (user.principal === 'employee' && !this.reflector.getAllAndOverride<boolean>(EMPLOYEE_ALLOWED_KEY, targets)) {
      throw new ForbiddenException({ message: 'Only the business owner can do this', details: { code: 'OWNER_ONLY' } });
    }

    req.user = user;

    return true;
  }
}
