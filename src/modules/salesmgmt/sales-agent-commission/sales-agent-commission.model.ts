import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { ISalesAgentCommission, ISalesAgentCommissionCreation } from './sales-agent-commission.interface';

/** salesmgmt.sales_agent_commission — commission accrued per bill / return (SRD 3.16). */
@Table({ schema: 'salesmgmt', tableName: 'sales_agent_commission' })
export class SalesAgentCommissionModel extends BusinessLineModel<ISalesAgentCommission, ISalesAgentCommissionCreation> implements ISalesAgentCommission {
  @Column({ type: DataType.UUID, allowNull: false })
  declare sales_agent_master_id: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_register_id: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare sales_return_register_id: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare business_date: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare commission_base: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare commission_pct: string;

  @Column({ type: DataType.DECIMAL(18, 2), allowNull: true })
  declare commission_amount: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.DATE, allowNull: true })
  declare paid_at: Date | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare paid_by: string | null;

  @Column({ type: DataType.STRING(50), allowNull: true })
  declare paid_reference: string | null;
}
