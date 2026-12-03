import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemReorderLevel, IItemReorderLevelCreation } from './item-reorder-level.interface';

/** inventorymgmt.item_reorder_level — min / reorder / max quantity per item and location (drives reorder suggestions, SRD 4.12). */
@Table({ schema: 'inventorymgmt', tableName: 'item_reorder_level', version: true })
export class ItemReorderLevelModel extends BusinessBaseModel<IItemReorderLevel, IItemReorderLevelCreation> implements IItemReorderLevel {
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare min_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare reorder_qty: string;

  @Column({ type: DataType.DECIMAL(18, 3), allowNull: true })
  declare max_qty: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare preferred_supplier_id: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare lead_time_days: number;

  declare version: number;
}
