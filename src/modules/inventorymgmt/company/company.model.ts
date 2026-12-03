import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ICompany, ICompanyCreation } from './company.interface';

/** inventorymgmt.company — manufacturer with a default margin (client Company). */
@Table({ schema: 'inventorymgmt', tableName: 'company', version: true })
export class CompanyModel extends BusinessBaseModel<ICompany, ICompanyCreation> implements ICompany {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare company_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare company_name: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare company_base_margin: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
