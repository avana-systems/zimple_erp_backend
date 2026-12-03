/** mastercreations.employee_role_scope row — a role granted to an employee, optionally at one location / until a date. */
export interface IEmployeeRoleScope {
  business_id: string;
  id: string;
  employee_master_id: string;
  role_master_id: string;
  location_master_id: string | null;
  valid_from: Date;
  valid_to: Date | null;
  granted_by: string | null;
  reason: string | null;
  created_at: Date;
}

export type IEmployeeRoleScopeCreation = Pick<IEmployeeRoleScope, 'business_id' | 'employee_master_id' | 'role_master_id'> &
  Partial<Pick<IEmployeeRoleScope, 'location_master_id' | 'valid_to' | 'granted_by' | 'reason'>>;

/** A grant as shown on the employee's roles tab. */
export interface EmployeeRoleGrant extends IEmployeeRoleScope {
  role_name: string;
  role_master_code: number;
  location_name: string | null;
  is_current: boolean;
}
