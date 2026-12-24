import { ConflictException } from '@nestjs/common';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { D } from '../../../common/utils/money.util';

export interface ApprovalRuleRow {
  id: string;
  min_amount: string;
  approver_permission: string;
}

/** The strictest active rule that a document of `amount` falls under, if any. */
export async function approvalRuleFor(sequelize: Sequelize, businessId: string, documentType: string, amount: string, transaction?: Transaction): Promise<ApprovalRuleRow | null> {
  const [rule] = await sequelize.query<ApprovalRuleRow>(
    `SELECT id, min_amount, approver_permission FROM purchasemgmt.purchase_approval_rule
      WHERE business_id = $1 AND document_type = $2 AND is_active AND min_amount <= $3::numeric ORDER BY min_amount DESC LIMIT 1`,
    { bind: [businessId, documentType, amount], type: QueryTypes.SELECT, transaction },
  );

  return rule ?? null;
}

/**
 * Posting gate (SRD 4.15): a document under an approval rule needs an approved request covering its current amount.
 * Otherwise 409 APPROVAL_REQUIRED (with the pending request, if one was raised).
 */
export async function assertApproved(sequelize: Sequelize, businessId: string, documentType: string, documentId: string, amount: string, transaction: Transaction) {
  const rule = await approvalRuleFor(sequelize, businessId, documentType, amount, transaction);

  if (!rule) return;

  const [request] = await sequelize.query<{ id: string; status: string; amount: string }>(
    `SELECT id, status, amount FROM purchasemgmt.purchase_approval_request
      WHERE business_id = $1 AND document_type = $2 AND document_id = $3 AND status IN ('pending', 'approved') ORDER BY created_at DESC LIMIT 1`,
    { bind: [businessId, documentType, documentId], type: QueryTypes.SELECT, transaction },
  );

  if (request?.status === 'approved' && D(request.amount).gte(amount)) return;

  throw new ConflictException({
    message: `Approval required: amount ${amount} is at or above the ${rule.min_amount} limit`,
    details: { code: 'APPROVAL_REQUIRED', purchase_approval_rule_id: rule.id, purchase_approval_request_id: request?.status === 'pending' ? request.id : null },
  });
}

export type ApprovalState = 'not_required' | 'not_requested' | 'pending' | 'approved' | 'rejected' | 'stale';

export interface ApprovalStatus {
  /** An active rule covers the amount: posting needs an approved request. */
  required: boolean;
  /** not_requested: required, nothing raised yet; stale: approved for a smaller amount than the document now has. */
  state: ApprovalState;
  rule: ApprovalRuleRow | null;
  request: { id: string; status: string; amount: string; decided_at: Date | null; decision_remarks: string | null } | null;
  /** Posting would pass the approval gate (same test as assertApproved). */
  can_post: boolean;
}

/** The approval badge of a document ("Approved" / "Pending approval"); documentId null for an unsaved one. */
export async function approvalStatus(
  sequelize: Sequelize,
  businessId: string,
  documentType: string,
  documentId: string | null,
  amount: string,
  transaction?: Transaction,
): Promise<ApprovalStatus> {
  const rule = await approvalRuleFor(sequelize, businessId, documentType, amount, transaction);
  const [request] = documentId
    ? await sequelize.query<{ id: string; status: string; amount: string; decided_at: Date | null; decision_remarks: string | null }>(
        `SELECT id, status, amount, decided_at, decision_remarks FROM purchasemgmt.purchase_approval_request
          WHERE business_id = $1 AND document_type = $2 AND document_id = $3 AND status <> 'cancelled' ORDER BY created_at DESC LIMIT 1`,
        { bind: [businessId, documentType, documentId], type: QueryTypes.SELECT, transaction },
      )
    : [];

  if (!rule) return { required: false, state: 'not_required', rule: null, request: request ?? null, can_post: true };

  let state: ApprovalState = 'not_requested';

  if (request?.status === 'approved') state = D(request.amount).gte(amount) ? 'approved' : 'stale';
  else if (request?.status === 'pending' || request?.status === 'rejected') state = request.status;

  return { required: true, state, rule, request: request ?? null, can_post: state === 'approved' };
}
