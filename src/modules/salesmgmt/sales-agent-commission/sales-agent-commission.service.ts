import { Injectable } from '@nestjs/common';
import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { BusinessAuthUser } from '../../../common/auth/auth-user.interface';
import { SqlWhere, sqlPage } from '../../../common/utils/sql-page.util';
import { CommissionQueryDto, PayCommissionDto } from './sales-agent-commission.dto';

/** Sales agent commission register (SRD 3.16). Rows accrue when agent bills / returns are posted. */
@Injectable()
export class SalesAgentCommissionService {
  constructor(private readonly sequelize: Sequelize) {}

  list(businessId: string, q: CommissionQueryDto) {
    const w = this.where(businessId, q);

    return sqlPage(
      this.sequelize,
      `SELECT c.*, a.sales_agent_name, s.bill_num, r.return_bill_num
         FROM salesmgmt.sales_agent_commission c
         JOIN salesmgmt.sales_agent_master a ON a.business_id = c.business_id AND a.id = c.sales_agent_master_id
         LEFT JOIN salesmgmt.sales_register s ON s.business_id = c.business_id AND s.id = c.sales_register_id
         LEFT JOIN salesmgmt.sales_return_register r ON r.business_id = c.business_id AND r.id = c.sales_return_register_id
        WHERE ${w.sql}`,
      w.bind,
      'c.business_date DESC, c.created_at DESC',
      q.page,
      q.pageSize,
    );
  }

  summary(businessId: string, q: CommissionQueryDto) {
    const w = this.where(businessId, q);

    return this.sequelize.query(
      `SELECT c.sales_agent_master_id, a.sales_agent_name,
              sum(c.commission_base) FILTER (WHERE c.status <> 'cancelled') AS commission_base,
              sum(c.commission_amount) FILTER (WHERE c.status = 'accrued') AS accrued,
              sum(c.commission_amount) FILTER (WHERE c.status = 'paid') AS paid
         FROM salesmgmt.sales_agent_commission c
         JOIN salesmgmt.sales_agent_master a ON a.business_id = c.business_id AND a.id = c.sales_agent_master_id
        WHERE ${w.sql} GROUP BY c.sales_agent_master_id, a.sales_agent_name ORDER BY a.sales_agent_name`,
      { bind: w.bind, type: QueryTypes.SELECT },
    );
  }

  async pay(auth: BusinessAuthUser, dto: PayCommissionDto) {
    const [, count] = await this.sequelize.query(
      `UPDATE salesmgmt.sales_agent_commission SET status = 'paid', paid_at = now(), paid_by = $3, paid_reference = $4, updated_at = now()
        WHERE business_id = $1 AND id = ANY($2::uuid[]) AND status = 'accrued'`,
      { bind: [auth.businessId, dto.ids, auth.actorId, dto.paid_reference ?? null] },
    );

    return { marked_paid: typeof count === 'number' ? count : (count as { rowCount?: number })?.rowCount ?? 0 };
  }

  private where(businessId: string, q: CommissionQueryDto) {
    return new SqlWhere('c.business_id = $1', businessId)
      .add('c.sales_agent_master_id = ?', q.sales_agent_master_id)
      .add('c.status = ?', q.status)
      .add('c.business_date >= ?::date', q.from)
      .add('c.business_date <= ?::date', q.to);
  }
}
