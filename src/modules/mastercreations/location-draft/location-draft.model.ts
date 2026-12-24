import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ILocationDraft, ILocationDraftCreation } from './location-draft.interface';

/** mastercreations.location_draft — "Save as Draft" on the Branch Creation & Edit screen, private to its author. */
@Table({ schema: 'mastercreations', tableName: 'location_draft' })
export class LocationDraftModel extends BusinessBaseModel<ILocationDraft, ILocationDraftCreation> implements ILocationDraft {
  @Column(DataType.UUID)
  declare location_master_id: string | null;

  @Column(DataType.TEXT)
  declare draft_title: string | null;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare payload: Record<string, unknown>;

  declare created_by: string;
}
