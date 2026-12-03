/** accounts.accounts_group row. */
export interface IAccountsGroup {
  business_id: string;
  id: string;
  acc_grp_code: number;
  acc_grp_name: string;
  nature_of_group_id: string;
  acc_grp_key: string | null;
  is_system: boolean;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type IAccountsGroupCreation = Pick<IAccountsGroup, 'business_id' | 'acc_grp_code' | 'acc_grp_name'> &
  Partial<Omit<IAccountsGroup, 'business_id' | 'id' | 'acc_grp_code' | 'acc_grp_name' | 'version' | 'created_at' | 'updated_at'>>;
