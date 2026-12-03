/** inventorymgmt.company row. */
export interface ICompany {
  business_id: string;
  id: string;
  company_code: number;
  company_name: string;
  company_base_margin: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ICompanyCreation = Pick<ICompany, 'business_id' | 'company_code' | 'company_name'> &
  Partial<Omit<ICompany, 'business_id' | 'id' | 'company_code' | 'company_name' | 'version' | 'created_at' | 'updated_at'>>;
