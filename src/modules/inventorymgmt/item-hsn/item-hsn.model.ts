import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemHsn, IItemHsnCreation } from './item-hsn.interface';

/** inventorymgmt.item_hsn — HSN (goods) / SAC (services) codes used by the business (client ItemHSN). */
@Table({ schema: 'inventorymgmt', tableName: 'item_hsn', version: true })
export class ItemHsnModel extends BusinessBaseModel<IItemHsn, IItemHsnCreation> implements IItemHsn {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_hsn_code: number;

  @Column({ type: DataType.STRING(8), allowNull: false })
  declare item_hsn: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare item_hsn_desc: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare item_hsn_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare item_tax_master_id: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
