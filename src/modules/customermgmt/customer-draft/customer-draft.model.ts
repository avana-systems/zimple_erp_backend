import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ICustomerDraft, ICustomerDraftCreation } from './customer-draft.interface';

/** customermgmt.customer_draft — "Save Draft" on the Create & Edit Customer screen, private to its author. */
@Table({ schema: 'customermgmt', tableName: 'customer_draft' })
export class CustomerDraftModel extends BusinessBaseModel<ICustomerDraft, ICustomerDraftCreation> implements ICustomerDraft {
  @Column(DataType.UUID)
  declare customer_master_id: string | null;

  @Column(DataType.TEXT)
  declare draft_title: string | null;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;

  declare created_by: string;
}
