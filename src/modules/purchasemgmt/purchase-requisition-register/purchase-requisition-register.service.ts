import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { ActorPermissionService } from '../../../common/auth/actor-permission.service';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { CancelDocumentDto } from '../../../common/dto/cancel-document.dto';
import { nextBusinessCode } from '../../../common/utils/business-code.util';
import { nextDocNo } from '../../../common/utils/doc-number.util';
import { todayIst } from '../../../common/utils/document-status.util';
import { D, qty, rate4 } from '../../../common/utils/money.util';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { PostingContextService } from '../../inventorymgmt/stock-register/posting-context.service';
import { approvalRuleFor } from '../purchase-approval/purchase-approval.util';
import { PurchaseOrderRegisterService } from '../purchase-order-register/purchase-order-register.service';
import { PurchasePriceHistoryService } from '../purchase-price-history/purchase-price-history.service';
import { ApproveRequisitionDto, ConvertRequisitionDto, RejectRequisitionDto, RequisitionQueryDto, SaveRequisitionDto } from './purchase-requisition-register.dto';
import { PurchaseRequisitionRegisterDetailsModel, PurchaseRequisitionRegisterModel } from './purchase-requisition-register.model';

/** Purchase requisitions (SRD 4.13): draft → submitted → approved / rejected → converted into purchase orders. */
@Injectable()
export class PurchaseRequisitionRegisterService {
  constructor(
    @InjectModel(PurchaseRequisitionRegisterModel) private readonly headers: typeof PurchaseRequisitionRegisterModel,
    @InjectModel(PurchaseRequisitionRegisterDetailsModel) private readonly lines: typeof PurchaseRequisitionRegisterDetailsModel,
    private readonly context: PostingContextService,
    private readonly orders: PurchaseOrderRegisterService,
    private readonly prices: PurchasePriceHistoryService,
    private readonly permissions: ActorPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  list(businessId: string, q: RequisitionQueryDto) {
    const w = new SqlWhere('h.business_id = $1', businessId).add('h.location_master_id = ?', q.location_master_id).add('h.status = ?', q.status);

    return sqlPage(
      this.sequelize,
      `SELECT h.*, (SELECT count(*)::int FROM purchasemgmt.purchase_requisition_register_details d WHERE d.business_id = h.business_id AND d.purchase_requisition_register_id = h.id) AS line_count
         FROM purchasemgmt.purchase_requisition_register h WHERE ${w.sql}`,
      w.bind,
      'h.requisition_date DESC, h.purchase_requisition_register_code DESC',
      q.page,
      q.pageSize,
    );
  }

  async getDetail(businessId: string, id: string) {
    const header = await this.header(businessId, id);
    const lines = await this.sequelize.query(
      `SELECT d.*, im.item_name FROM purchasemgmt.purchase_requisition_register_details d
         JOIN inventorymgmt.item_master im ON im.business_id = d.business_id AND im.id = d.item_master_id
        WHERE d.business_id = $1 AND d.purchase_requisition_register_id = $2 ORDER BY d.line_no`,
      { bind: [businessId, id], type: QueryTypes.SELECT },
    );

    return { ...header.toJSON(), lines };
  }

  async create(auth: BusinessAuthUser, dto: SaveRequisitionDto) {
    const id = await this.sequelize.transaction((t) => this.save(auth, null, dto, t));

    return this.getDetail(auth.businessId, id);
  }

  async replace(auth: BusinessAuthUser, id: string, dto: SaveRequisitionDto) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['draft'], 'edit');
      await this.save(auth, header, dto, t);
    });

    return this.getDetail(auth.businessId, id);
  }

  async submit(auth: BusinessAuthUser, id: string) {
    await this.transition(auth, id, ['draft'], 'submit', { status: 'submitted', submitted_at: new Date() });

    return this.getDetail(auth.businessId, id);
  }

  async approve(auth: BusinessAuthUser, id: string, dto: ApproveRequisitionDto) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, ['submitted'], 'approve');

      const lines = await this.lines.findAll({ where: { business_id: auth.businessId, purchase_requisition_register_id: id }, transaction: t });
      let value = D(0);

      for (const line of lines) {
        const approved = dto.approved_qty?.[line.id] ?? line.required_qty;

        if (D(approved).isNegative() || D(approved).gt(line.required_qty)) {
          throw new BadRequestException({ message: `Approved quantity must be between 0 and ${line.required_qty}`, details: { code: 'INVALID_QTY', line_id: line.id } });
        }
        value = value.plus(D(approved).times(line.estimated_rate ?? 0));
        await line.update({ approved_qty: qty(approved) }, { transaction: t });
      }

      const rule = await approvalRuleFor(this.sequelize, auth.businessId, 'purchase_requisition', value.toFixed(2), t);

      await this.permissions.assert(auth, rule?.approver_permission ?? 'purchasemgmt.approval.manage', 'You cannot approve requisitions', t);
      await header.update({ status: 'approved', approved_at: new Date(), approved_by: auth.actorId, updated_by: auth.actorId }, { transaction: t });
    });

    return this.getDetail(auth.businessId, id);
  }

  async reject(auth: BusinessAuthUser, id: string, dto: RejectRequisitionDto) {
    await this.permissions.assert(auth, 'purchasemgmt.approval.manage', 'You cannot reject requisitions');
    await this.transition(auth, id, ['submitted'], 'reject', { status: 'rejected', rejection_reason: dto.rejection_reason, approved_by: auth.actorId, approved_at: new Date() });

    return this.getDetail(auth.businessId, id);
  }

  async cancel(auth: BusinessAuthUser, id: string, dto: CancelDocumentDto) {
    await this.transition(auth, id, ['draft', 'submitted', 'approved'], 'cancel', {
      status: 'cancelled',
      cancelled_at: new Date(),
      cancelled_by: auth.actorId,
      cancel_reason: dto.cancel_reason,
    });

    return this.getDetail(auth.businessId, id);
  }

  /** One draft purchase order per supplier; rates default to the last purchase rate. */
  async convert(auth: BusinessAuthUser, id: string, dto: ConvertRequisitionDto) {
    const header = await this.header(auth.businessId, id);

    this.assertStatus(header, ['approved'], 'convert');

    const lines = await this.lines.findAll({ where: { business_id: auth.businessId, purchase_requisition_register_id: id }, order: [['line_no', 'ASC']] });
    const bySupplier = new Map<string, { item_master_id: string; item_child_qty: string; item_child_purchase_rate: string }[]>();

    for (const line of lines) {
      const units = line.approved_qty ?? line.required_qty;

      if (D(units).lte(0)) continue;

      const last = await this.prices.last(auth.businessId, line.item_master_id, line.preferred_supplier_id);
      const supplier = line.preferred_supplier_id ?? dto.account_master_id ?? last?.account_master_id;
      const rate = line.estimated_rate ?? last?.item_child_purchase_rate;

      if (!supplier) throw new BadRequestException({ message: `Line ${line.line_no}: no supplier; send account_master_id`, details: { code: 'SUPPLIER_REQUIRED', line_id: line.id } });
      if (!rate) throw new BadRequestException({ message: `Line ${line.line_no}: no rate known; set estimated_rate`, details: { code: 'RATE_REQUIRED', line_id: line.id } });

      bySupplier.set(supplier, [...(bySupplier.get(supplier) ?? []), { item_master_id: line.item_master_id, item_child_qty: units, item_child_purchase_rate: rate4(rate) }]);
    }

    if (!bySupplier.size) throw new BadRequestException({ message: 'Nothing approved to order', details: { code: 'NO_LINES' } });

    const orders = [];

    for (const [supplier, poLines] of bySupplier) {
      const po = await this.orders.create(auth, {
        location_master_id: header.location_master_id,
        account_master_id: supplier,
        purchase_order_date: dto.purchase_order_date ?? todayIst(),
        expected_date: header.required_by ?? undefined,
        remarks: `From requisition ${header.requisition_no}`,
        lines: poLines,
      } as never);

      orders.push({ purchase_order_register_id: po.id, purchase_order_no: (po as Record<string, unknown>).purchase_order_no, account_master_id: supplier });
    }

    await header.update({ status: 'converted', converted_purchase_order_id: orders[0].purchase_order_register_id, updated_by: auth.actorId });

    return { requisition: await this.getDetail(auth.businessId, id), purchase_orders: orders };
  }

  private async save(auth: BusinessAuthUser, existing: PurchaseRequisitionRegisterModel | null, dto: SaveRequisitionDto, t: Transaction): Promise<string> {
    const location = await this.context.location(auth.businessId, dto.location_master_id, t);
    const date = dto.requisition_date ?? todayIst();
    const year = await this.context.yearFor(auth.businessId, location.legal_entity_master_id, date, t);
    const values = {
      location_master_id: location.id,
      requisition_date: date,
      financial_year_id: year.id,
      financial_year: year.fy_label,
      required_by: dto.required_by ?? null,
      priority: dto.priority ?? 'normal',
      remarks: dto.remarks ?? null,
    };
    let header: PurchaseRequisitionRegisterModel;

    if (existing) {
      header = await existing.update({ ...values, updated_by: auth.actorId }, { transaction: t });
      await this.lines.destroy({ where: { business_id: auth.businessId, purchase_requisition_register_id: existing.id }, transaction: t });
    } else {
      const code = await nextBusinessCode(this.sequelize, t, 'purchasemgmt.purchase_requisition_register', 'purchase_requisition_register_code', auth.businessId);

      header = await this.headers.create(
        {
          ...values,
          business_id: auth.businessId,
          purchase_requisition_register_code: code,
          requisition_no: await nextDocNo(this.sequelize, t, 'purchasemgmt.purchase_requisition_register', auth.businessId, year.id, 'PRQ', year.fy_label),
          requested_by: auth.actorId,
          status: 'draft',
          created_by: auth.actorId,
        },
        { transaction: t },
      );
    }

    await this.lines.bulkCreate(
      dto.lines.map((l, i) => {
        if (D(l.required_qty).lte(0)) throw new BadRequestException({ message: `Line ${i + 1}: quantity must be greater than zero`, details: { code: 'INVALID_QTY' } });

        return {
          business_id: auth.businessId,
          purchase_requisition_register_id: header.id,
          line_no: i + 1,
          item_master_id: l.item_master_id,
          required_qty: qty(l.required_qty),
          preferred_supplier_id: l.preferred_supplier_id ?? null,
          estimated_rate: l.estimated_rate ? rate4(l.estimated_rate) : null,
          remarks: l.remarks ?? null,
        };
      }),
      { transaction: t },
    );

    return header.id;
  }

  private async transition(auth: BusinessAuthUser, id: string, from: string[], action: string, values: Record<string, unknown>) {
    await this.sequelize.transaction(async (t) => {
      const header = await this.header(auth.businessId, id, t);

      this.assertStatus(header, from, action);
      await header.update({ ...values, updated_by: auth.actorId }, { transaction: t });
    });
  }

  private assertStatus(header: PurchaseRequisitionRegisterModel, allowed: string[], action: string) {
    if (!allowed.includes(header.status)) {
      throw new ConflictException({ message: `Cannot ${action} a ${header.status} requisition`, details: { code: 'INVALID_DOCUMENT_STATUS', allowed } });
    }
  }

  private async header(businessId: string, id: string, transaction?: Transaction) {
    const row = await this.headers.findOne({ where: { business_id: businessId, id }, transaction, lock: transaction?.LOCK.UPDATE });

    if (!row) throw new NotFoundException({ message: 'Requisition not found', details: { code: 'REQUISITION_NOT_FOUND' } });

    return row;
  }
}
