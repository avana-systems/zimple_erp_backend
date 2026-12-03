import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UseGuards,
  applyDecorators,
  createParamDecorator,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthUser } from './auth-user.interface';

export const IS_PUBLIC_KEY = 'isPublic';
export const EMPLOYEE_ALLOWED_KEY = 'employeeAllowed';
export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

/** Skips the global JwtAuthGuard (login, sign-up, plan listing...). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Lets employee tokens reach the route (routes are owner-only by default).
 * Use for an employee's own endpoints; for business data use @RequirePermission instead.
 */
export const EmployeeAllowed = () => SetMetadata(EMPLOYEE_ALLOWED_KEY, true);

/**
 * Owner: always allowed. Employee: allowed when any of their active roles grants ALL listed
 * central_data_permission codes. Also implies @EmployeeAllowed() and @RequireBusiness().
 */
export const RequirePermission = (...codes: string[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS_KEY, codes),
    SetMetadata(EMPLOYEE_ALLOWED_KEY, true),
    RequireBusiness(),
  );

/** Injects the authenticated user: `@CurrentUser() user: AuthUser`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest<Request & { user: AuthUser }>().user,
);

@Injectable()
class BusinessRequiredGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const user = ctx.switchToHttp().getRequest<{ user?: AuthUser }>().user;

    if (!user?.businessId) {
      throw new ForbiddenException({
        message: 'Select or register a business first',
        details: { code: 'BUSINESS_REQUIRED' },
      });
    }

    return true;
  }
}

/** Route needs a business in the token; use `BusinessAuthUser` for the injected user. */
export const RequireBusiness = () => applyDecorators(UseGuards(BusinessRequiredGuard), ApiBearerAuth());
