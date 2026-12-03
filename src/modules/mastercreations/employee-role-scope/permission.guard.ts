import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthUser } from '../../../common/auth/auth-user.interface';
import { REQUIRED_PERMISSIONS_KEY } from '../../../common/auth/decorators';
import { EmployeeRoleScopeService } from './employee-role-scope.service';

/**
 * Global guard (after JwtAuthGuard) enforcing @RequirePermission(...codes).
 * Owners pass; employees need every listed code through a current role grant.
 * Grants restricted to one location currently count business-wide; per-location checks come with POS.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly scopes: EmployeeRoleScopeService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRED_PERMISSIONS_KEY, [ctx.getHandler(), ctx.getClass()]);
    const req = ctx.switchToHttp().getRequest<{ user?: AuthUser; permissions?: string[] }>();
    const user = req.user;

    if (!required?.length || !user || user.principal === 'owner') return true;
    if (!user.businessId || !user.employeeId) return false;

    req.permissions ??= await this.scopes.permissionsFor(user.businessId, user.employeeId);

    const missing = required.filter((code) => !req.permissions!.includes(code));

    if (missing.length) {
      throw new ForbiddenException({ message: 'You do not have permission to do this', details: { code: 'PERMISSION_DENIED', missing } });
    }

    return true;
  }
}
