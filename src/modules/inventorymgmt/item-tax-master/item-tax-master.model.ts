import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IItemTaxMaster, IItemTaxMasterCreation } from './item-tax-master.interface';

/** inventorymgmt.item_tax_master — GST slabs of the business, copied from central data (client ItemTaxMaster). */
@Table({ schema: 'inventorymgmt', tableName: 'item_tax_master', version: true })
export class ItemTaxMasterModel extends BusinessBaseModel<IItemTaxMaster, IItemTaxMasterCreation> implements IItemTaxMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare item_tax_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare item_tax_name: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare item_tax_symbol: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: false })
  declare item_tax_rate: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare item_cess_rate: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
