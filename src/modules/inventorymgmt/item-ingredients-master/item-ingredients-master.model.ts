import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemIngredientsMaster, IItemIngredientsMasterCreation } from './item-ingredients-master.interface';

/** inventorymgmt.item_ingredients_master — ingredients with veg marker and hazard level (client ItemIngredientsMaster). */
@Table({ schema: 'inventorymgmt', tableName: 'item_ingredients_master', version: true })
export class ItemIngredientsMasterModel extends BusinessBaseModel<IItemIngredientsMaster, IItemIngredientsMasterCreation> implements IItemIngredientsMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_ingredients_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare ingredient_name: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare ingredient_description: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare ingredient_is_red_dot: boolean | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare ingredient_is_allergen: boolean | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare ingredient_health_hazard_level: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
