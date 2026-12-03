import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IPurchaseApprovalRequest, IPurchaseApprovalRequestCreation, IPurchaseApprovalRule, IPurchaseApprovalRuleCreation } from './purchase-approval.interface';

/** purchasemgmt.purchase_approval_rule — documents above an amount need approval before posting (SRD 4.15). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_approval_rule', version: true })
export class PurchaseApprovalRuleModel extends BusinessBaseModel<IPurchaseApprovalRule, IPurchaseApprovalRuleCreation> implements IPurchaseApprovalRule {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_approval_rule_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare document_type: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare min_amount: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare approver_permission: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  declare version: number;
}

/** purchasemgmt.purchase_approval_request — the approval queue. */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_approval_request', version: true })
export class PurchaseApprovalRequestModel extends BusinessBaseModel<IPurchaseApprovalRequest, IPurchaseApprovalRequestCreation> implements IPurchaseApprovalRequest {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_approval_request_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare document_type: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare document_id: string;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare document_no: string | null;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare amount: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare purchase_approval_rule_id: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare requested_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare requested_at: Date;

  @Column({ type: DataType.UUID, allowNull: true })
  declare decided_by: string | null;

  @Column({ type: DataType.DATE, allowNull: true })
  declare decided_at: Date | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare decision_remarks: string | null;

  declare version: number;
}
