import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IItemBinAssignment, IItemBinAssignmentCreation } from './item-bin-assignment.interface';

/** inventorymgmt.item_bin_assignment — which bins an item is stored in at a location. */
@Table({ schema: 'inventorymgmt', tableName: 'item_bin_assignment' })
export class ItemBinAssignmentModel extends BusinessLineModel<IItemBinAssignment, IItemBinAssignmentCreation> implements IItemBinAssignment {
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare bin_location_id: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_default: boolean;

  @Column({ type: DataType.UUID, allowNull: true })
  declare created_by: string | null;
}
