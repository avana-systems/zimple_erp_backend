import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemDraft, IItemDraftCreation } from './item-draft.interface';

/** inventorymgmt.item_draft — "Save Draft" on the Create & Edit Item screen, private to its author. */
@Table({ schema: 'inventorymgmt', tableName: 'item_draft' })
export class ItemDraftModel extends BusinessBaseModel<IItemDraft, IItemDraftCreation> implements IItemDraft {
  @Column(DataType.UUID)
  declare item_master_id: string | null;

  @Column(DataType.TEXT)
  declare draft_title: string | null;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;

  declare created_by: string;
}
