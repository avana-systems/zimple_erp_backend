/** salesmgmt.sales_agent_master row. */
export interface ISalesAgentMaster {
  business_id: string;
  id: string;
  sales_agent_master_code: number;
  sales_agent_name: string;
  sales_agent_phone: string | null;
  commission_pct: string | null;
  commission_basis: string | null;
  employee_master_id: string | null;
  about: string | null;
  is_active: boolean;
  created_by: string | null;
  updated_by: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
}

export type ISalesAgentMasterCreation = Pick<ISalesAgentMaster, 'business_id' | 'sales_agent_master_code' | 'sales_agent_name'> &
  Partial<Omit<ISalesAgentMaster, 'business_id' | 'id' | 'sales_agent_master_code' | 'sales_agent_name' | 'version' | 'created_at' | 'updated_at'>>;
