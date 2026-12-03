import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemBrand, IItemBrandCreation } from './item-brand.interface';

/** inventorymgmt.item_brand — brand of a company with a default margin (client ItemBrand). */
@Table({ schema: 'inventorymgmt', tableName: 'item_brand', version: true })
export class ItemBrandModel extends BusinessBaseModel<IItemBrand, IItemBrandCreation> implements IItemBrand {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_brand_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_brand_name: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare company_id: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare item_brand_base_margin: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
