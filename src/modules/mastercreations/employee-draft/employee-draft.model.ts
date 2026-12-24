import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IEmployeeDraft, IEmployeeDraftCreation } from '../employee-master/employee-master.interface';

/** mastercreations.employee_draft — "Save as Draft" on the Add / Edit Employee screen, private to its author. */
@Table({ schema: 'mastercreations', tableName: 'employee_draft' })
export class EmployeeDraftModel extends BusinessBaseModel<IEmployeeDraft, IEmployeeDraftCreation> implements IEmployeeDraft {
  @Column(DataType.UUID)
  declare employee_master_id: string | null;

  @Column(DataType.TEXT)
  declare draft_title: string | null;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;

  declare created_by: string;
}
