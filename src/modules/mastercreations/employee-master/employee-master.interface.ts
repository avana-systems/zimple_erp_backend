export enum EmployeeStatus {
  Active = 'active',
  Inactive = 'inactive',
  Exited = 'exited',
}

export const GENDERS = ['male', 'female', 'other'] as const;
export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'intern'] as const;

/** mastercreations.employee_master row (client EmployeeMaster). */
export interface IEmployeeMaster {
  business_id: string;
  id: string;
  employee_master_code: number;
  first_name: string;
  middle_name: string | null;
  last_name: string | null;
  mobile: string | null;
  whatsapp: string | null;
  email: string | null;
  date_of_birth: string | null;
  gender: (typeof GENDERS)[number] | null;
  address: string | null;
  city: string | null;
  pin: string | null;
  current_address: string | null;
  spouse_name: string | null;
  spouse_mobile_number: string | null;
  father_name: string | null;
  father_mobile_number: string | null;
  mother_name: string | null;
  mother_mobile_number: string | null;
  username: string;
  password_hash: string | null;
  bank_name: string | null;
  bank_acc_name: string | null;
  bank_acc_num_enc: Buffer | null;
  bank_acc_last4: string | null;
  bank_ifsc_code: string | null;
  location_master_id: string | null;
  department: string | null;
  designation: string | null;
  employment_type: (typeof EMPLOYMENT_TYPES)[number] | null;
  joining_date: string | null;
  exit_date: string | null;
  reporting_to_id: string | null;
  status: EmployeeStatus;
  failed_login_count: number;
  locked_until: Date | null;
  password_changed_at: Date | null;
  last_login_at: Date | null;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IEmployeeMasterCreation = Pick<IEmployeeMaster, 'business_id' | 'employee_master_code' | 'first_name' | 'username'> &
  Partial<Omit<IEmployeeMaster, 'business_id' | 'id' | 'employee_master_code' | 'first_name' | 'username' | 'version' | 'created_at' | 'updated_at'>>;

/** Never leave the server. */
export const SECRET_FIELDS = ['password_hash', 'bank_acc_num_enc', 'failed_login_count', 'locked_until'] as const;

/** Restricted personal / salary data (SRD §3.8): shown only to the owner or with mastercreations.employee.sensitive.view. */
export const SENSITIVE_FIELDS = [
  'date_of_birth', 'gender', 'address', 'current_address',
  'spouse_name', 'spouse_mobile_number', 'father_name', 'father_mobile_number', 'mother_name', 'mother_mobile_number',
  'bank_name', 'bank_acc_name', 'bank_acc_last4', 'bank_ifsc_code',
] as const;

export type EmployeeView = Omit<IEmployeeMaster, (typeof SECRET_FIELDS)[number]> & { sensitive_hidden: boolean };
