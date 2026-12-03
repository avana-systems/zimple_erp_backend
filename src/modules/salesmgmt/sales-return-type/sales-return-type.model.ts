import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ISalesReturnType, ISalesReturnTypeCreation } from './sales-return-type.interface';

/** salesmgmt.sales_return_type — return reasons (client SalesReturnType). */
@Table({ schema: 'salesmgmt', tableName: 'sales_return_type', version: true })
export class SalesReturnTypeModel extends BusinessBaseModel<ISalesReturnType, ISalesReturnTypeCreation> implements ISalesReturnType {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare sales_return_type_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare sales_return_type_name: string;

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare sales_return_type_symbol: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare purpose: string | null;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare restock_default: boolean | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
