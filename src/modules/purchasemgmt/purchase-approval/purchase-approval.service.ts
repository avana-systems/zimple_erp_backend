import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { ApprovalDocumentType, ApprovalQueryDto, CreateApprovalRuleDto, DecideApprovalDto, RequestApprovalDto, UpdateApprovalRuleDto } from './purchase-approval.dto';
import { PurchaseApprovalRequestModel, PurchaseApprovalRuleModel } from './purchase-approval.model';
import { approvalRuleFor } from './purchase-approval.util';

/** Where each approvable document lives and which column holds its number / amount. */
const DOCUMENTS: Record<ApprovalDocumentType, { table: string; no: string; amount: string; states: string[]; label: string }> = {
  purchase_order: { table: 'purchase_order_register', no: 'purchase_order_no', amount: 'net_amount', states: ['draft'], label: 'Purchase order' },
  purchase_invoice: { table: 'purchase_invoice_register', no: 'purchase_invoice_no', amount: 'net_amount', states: ['draft'], label: 'Purchase invoice' },
  purchase_requisition: {
    table: 'purchase_requisition_register',
    no: 'requisition_no',
    amount: `(SELECT COALESCE(sum(d.required_qty * COALESCE(d.estimated_rate, 0)), 0) FROM purchasemgmt.purchase_requisition_register_details d
               WHERE d.business_id = h.business_id AND d.purchase_requisition_register_id = h.id)`,
    states: ['submitted'],
    label: 'Purchase requisition',
  },
};

/** Purchase approval rules and queue (SRD 4.15). */
@Injectable()
export class PurchaseApprovalService {
  constructor(
    @InjectModel(PurchaseApprovalRuleModel) private readonly rules: typeof PurchaseApprovalRuleModel,
    @InjectModel(PurchaseApprovalRequestModel) private readonly requests: typeof PurchaseApprovalRequestModel,
    private readonly permissions: ActorPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  listRules(businessId: string) {
    return this.rules.findAll({ where: { business_id: businessId }, order: [['document_type', 'ASC'], ['min_amount', 'ASC']] });
  }

  createRule(auth: BusinessAuthUser, dto: CreateApprovalRuleDto) {
    return this.sequelize.transaction(async (transaction) =>
      this.rules.create(
        {
          ...dto,
          business_id: auth.businessId,
          purchase_approval_rule_code: await nextBusinessCode(this.sequelize, transaction, 'purchasemgmt.purchase_approval_rule', 'purchase_approval_rule_code', auth.businessId),
          created_by: auth.actorId,
        },
        { transaction },
      ),
    );
  }

  async updateRule(auth: BusinessAuthUser, id: string, dto: UpdateApprovalRuleDto) {
    const rule = await this.rules.findOne({ where: { business_id: auth.businessId, id } });

    if (!rule) throw new NotFoundException({ message: 'Approval rule not found', details: { code: 'APPROVAL_RULE_NOT_FOUND' } });

    return rule.update({ ...dto, updated_by: auth.actorId });
  }

  /** The approval queue. */
  list(businessId: string, q: ApprovalQueryDto) {
    const w = new SqlWhere('r.business_id = $1', businessId).add('r.status = ?', q.status).add('r.document_type = ?', q.document_type).add('r.document_id = ?', q.document_id);

    return sqlPage(
      this.sequelize,
      `SELECT r.*, ru.min_amount, ru.approver_permission FROM purchasemgmt.purchase_approval_request r
         JOIN purchasemgmt.purchase_approval_rule ru ON ru.business_id = r.business_id AND ru.id = r.purchase_approval_rule_id
        WHERE ${w.sql}`,
      w.bind,
      'r.requested_at DESC',
      q.page,
      q.pageSize,
    );
  }

  /** Raises an approval request for a document that falls under a rule. */
  request(auth: BusinessAuthUser, dto: RequestApprovalDto) {
    return this.sequelize.transaction(async (transaction) => {
      const doc = DOCUMENTS[dto.document_type];
      const [row] = await this.sequelize.query<{ id: string; no: string | null; amount: string; status: string }>(
        `SELECT h.id, h.${doc.no} AS no, ${doc.amount} AS amount, h.status FROM purchasemgmt.${doc.table} h WHERE h.business_id = $1 AND h.id = $2 FOR UPDATE`,
        { bind: [auth.businessId, dto.document_id], type: QueryTypes.SELECT, transaction },
      );

      if (!row) throw new NotFoundException({ message: `${doc.label} not found`, details: { code: 'DOCUMENT_NOT_FOUND' } });
      if (!doc.states.includes(row.status)) throw new ConflictException({ message: `${doc.label} must be ${doc.states.join(' / ')} to request approval`, details: { code: 'INVALID_DOCUMENT_STATUS' } });

      const rule = await approvalRuleFor(this.sequelize, auth.businessId, dto.document_type, row.amount, transaction);

      if (!rule) throw new BadRequestException({ message: 'No approval rule applies to this document', details: { code: 'APPROVAL_NOT_NEEDED' } });

      // A new request replaces stale pending / approved ones (e.g. after the draft changed).
      await this.sequelize.query(
        `UPDATE purchasemgmt.purchase_approval_request SET status = 'cancelled', updated_at = now()
          WHERE business_id = $1 AND document_type = $2 AND document_id = $3 AND status IN ('pending', 'approved')`,
        { bind: [auth.businessId, dto.document_type, dto.document_id], transaction },
      );

      return this.requests.create(
        {
          business_id: auth.businessId,
          purchase_approval_request_code: await nextBusinessCode(this.sequelize, transaction, 'purchasemgmt.purchase_approval_request', 'purchase_approval_request_code', auth.businessId),
          document_type: dto.document_type,
          document_id: dto.document_id,
          document_no: row.no,
          amount: row.amount,
          purchase_approval_rule_id: rule.id,
          status: 'pending',
          requested_by: auth.actorId,
          created_by: auth.actorId,
        },
        { transaction },
      );
    });
  }

  decide(auth: BusinessAuthUser, id: string, decision: 'approved' | 'rejected', dto: DecideApprovalDto) {
    return this.sequelize.transaction(async (transaction) => {
      const request = await this.requests.findOne({ where: { business_id: auth.businessId, id }, transaction, lock: transaction.LOCK.UPDATE });

      if (!request) throw new NotFoundException({ message: 'Approval request not found', details: { code: 'APPROVAL_REQUEST_NOT_FOUND' } });
      if (request.status !== 'pending') throw new ConflictException({ message: `Request is already ${request.status}`, details: { code: 'INVALID_DOCUMENT_STATUS' } });

      const [rule] = await this.sequelize.query<{ approver_permission: string }>('SELECT approver_permission FROM purchasemgmt.purchase_approval_rule WHERE business_id = $1 AND id = $2', {
        bind: [auth.businessId, request.purchase_approval_rule_id],
        type: QueryTypes.SELECT,
        transaction,
      });

      await this.permissions.assert(auth, rule.approver_permission, 'You cannot decide this approval', transaction);
      if (auth.principal === 'employee' && request.requested_by === auth.actorId) {
        throw new ForbiddenException({ message: 'You cannot approve your own request', details: { code: 'SELF_APPROVAL' } });
      }

      return request.update({ status: decision, decided_by: auth.actorId, decided_at: new Date(), decision_remarks: dto.decision_remarks, updated_by: auth.actorId }, { transaction });
    });
  }
}
