/** purchasemgmt.purchase_approval_rule — documents above an amount need approval before posting (SRD 4.15). */
export interface IPurchaseApprovalRule {
  business_id: string;
  id: string;
  purchase_approval_rule_code: number;
  document_type: string;
  min_amount: string;
  approver_permission: string;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IPurchaseApprovalRuleCreation = Partial<IPurchaseApprovalRule> & Pick<IPurchaseApprovalRule, 'business_id'>;

/** purchasemgmt.purchase_approval_request — the approval queue. */
export interface IPurchaseApprovalRequest {
  business_id: string;
  id: string;
  purchase_approval_request_code: number;
  document_type: string;
  document_id: string;
  document_no: string | null;
  amount: string;
  purchase_approval_rule_id: string;
  status: string;
  requested_by: string | null;
  requested_at: Date;
  decided_by: string | null;
  decided_at: Date | null;
  decision_remarks: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  updated_by: string | null;
  version: number;
}

export type IPurchaseApprovalRequestCreation = Partial<IPurchaseApprovalRequest> & Pick<IPurchaseApprovalRequest, 'business_id'>;
