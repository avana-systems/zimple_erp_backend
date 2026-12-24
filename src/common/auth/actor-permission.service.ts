import { ForbiddenException, Global, Injectable, Module } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { AuthUser } from './auth-user.interface';

/**
 * Permission checks inside a service (discount override, approvals): owners hold every permission,
 * employees hold the union of their current role grants.
 */
@Injectable()
export class ActorPermissionService {
  constructor(private readonly sequelize: Sequelize) {}

  async has(auth: AuthUser, code: string, transaction?: Transaction): Promise<boolean> {
    if (auth.principal === 'owner') return true;

    const [row] = await this.sequelize.query<{ ok: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM mastercreations.employee_role_scope ers
           JOIN mastercreations.role_permission rp ON rp.business_id = ers.business_id AND rp.role_master_id = ers.role_master_id
          WHERE ers.business_id = $1 AND ers.employee_master_id = $2 AND rp.permission_code = $3
            AND ers.valid_from <= now() AND (ers.valid_to IS NULL OR ers.valid_to > now())) AS ok`,
      { bind: [auth.businessId, auth.employeeId, code], type: QueryTypes.SELECT, transaction },
    );

    return !!row?.ok;
  }

  /** Which of the given codes the actor holds (owners: all), in one query. */
  async heldOf(auth: AuthUser, codes: string[], transaction?: Transaction): Promise<Set<string>> {
    if (auth.principal === 'owner') return new Set(codes);
    if (!codes.length) return new Set();

    const rows = await this.sequelize.query<{ permission_code: string }>(
      `SELECT DISTINCT rp.permission_code FROM mastercreations.employee_role_scope ers
         JOIN mastercreations.role_permission rp ON rp.business_id = ers.business_id AND rp.role_master_id = ers.role_master_id
        WHERE ers.business_id = $1 AND ers.employee_master_id = $2 AND rp.permission_code = ANY($3::text[])
          AND ers.valid_from <= now() AND (ers.valid_to IS NULL OR ers.valid_to > now())`,
      { bind: [auth.businessId, auth.employeeId, codes], type: QueryTypes.SELECT, transaction },
    );

    return new Set(rows.map((r) => r.permission_code));
  }

  async assert(auth: AuthUser, code: string, message: string, transaction?: Transaction): Promise<void> {
    if (!(await this.has(auth, code, transaction))) {
      throw new ForbiddenException({ message, details: { code: 'PERMISSION_REQUIRED', permission: code } });
    }
  }
}

@Global()
@Module({ providers: [ActorPermissionService], exports: [ActorPermissionService] })
export class ActorPermissionModule {}
