import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ISalesType, ISalesTypeCreation } from './sales-type.interface';

/** salesmgmt.sales_type — retail, wholesale, B2B, online (client SalesType). */
@Table({ schema: 'salesmgmt', tableName: 'sales_type', version: true })
export class SalesTypeModel extends BusinessBaseModel<ISalesType, ISalesTypeCreation> implements ISalesType {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare sales_type_name: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare sales_type_symbol: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare purpose: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
