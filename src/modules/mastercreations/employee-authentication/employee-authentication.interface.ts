import { TokenPair } from '../../../common/auth/base-session.service';
import { EmployeeView } from '../employee-master/employee-master.interface';

export interface EmployeeBusinessSummary {
  business_id: string;
  business_master_code: number;
  business_name: string;
}

export interface EmployeeLoginResult {
  employee: EmployeeView;
  business: EmployeeBusinessSummary;
  /** Permission codes from the employee's current roles — drives which screens the app shows. */
  permissions: string[];
  tokens: TokenPair;
}

export interface EmployeeMeResult {
  employee: EmployeeView;
  business: EmployeeBusinessSummary;
  permissions: string[];
}
