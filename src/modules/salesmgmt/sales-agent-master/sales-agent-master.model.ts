import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ISalesAgentMaster, ISalesAgentMasterCreation } from './sales-agent-master.interface';

/** salesmgmt.sales_agent_master — sales agents earning commission (SRD 3.15). */
@Table({ schema: 'salesmgmt', tableName: 'sales_agent_master', version: true })
export class SalesAgentMasterModel extends BusinessBaseModel<ISalesAgentMaster, ISalesAgentMasterCreation> implements ISalesAgentMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_agent_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare sales_agent_name: string;

  @Column({ type: DataType.STRING(16), allowNull: true })
  declare sales_agent_phone: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare commission_pct: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare commission_basis: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare employee_master_id: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
