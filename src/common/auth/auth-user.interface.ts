/** Who a token belongs to: a business owner (owner_master) or a staff member (employee_master). */
export type Principal = 'owner' | 'employee';

/** Identity attached to `request.user` by the global JwtAuthGuard. */
export interface AuthUser {
  principal: Principal;
  /** mastercreations.owner_master.id — set for owner tokens. */
  ownerId: string | null;
  /** mastercreations.employee_master.id — set for employee tokens. */
  employeeId: string | null;
  /** owner_id or employee_master_id: the id written to created_by / updated_by. */
  actorId: string;
  /** owner_session.id or employee_session.id */
  sessionId: string;
  /** business_master.id — owners pick or register one; employees always have one. */
  businessId: string | null;
}

/** An owner's token. Routes are owner-only unless marked @RequirePermission() / @EmployeeAllowed(). */
export interface OwnerAuthUser extends AuthUser {
  principal: 'owner';
  ownerId: string;
}

/** Any token that carries a business (routes decorated with @RequireBusiness()). */
export interface BusinessAuthUser extends AuthUser {
  businessId: string;
}

/** An employee's token — always bound to the employee's business. */
export interface EmployeeAuthUser extends BusinessAuthUser {
  principal: 'employee';
  employeeId: string;
}

export interface AccessTokenPayload {
  /** owner id or employee id */
  sub: string;
  /** session id */
  sid: string;
  /** business id */
  bid?: string;
  /** principal; absent = owner */
  prn?: Principal;
  typ: 'access';
}

export interface MfaChallengePayload {
  sub: string;
  typ: 'mfa';
}
