/** salesmgmt.sales_agent_commission — commission accrued per bill / return (SRD 3.16). */
export interface ISalesAgentCommission {
  business_id: string;
  id: string;
  sales_agent_master_id: string;
  sales_register_id: string | null;
  sales_return_register_id: string | null;
  business_date: string;
  commission_base: string;
  commission_pct: string;
  commission_amount: string;
  status: string;
  paid_at: Date | null;
  paid_by: string | null;
  paid_reference: string | null;
  created_at: Date;
  updated_at: Date;
}

export type ISalesAgentCommissionCreation = Partial<ISalesAgentCommission> & Pick<ISalesAgentCommission, 'business_id'>;
