import { Column, DataType, Default, DeletedAt, Table } from 'sequelize-typescript';
import { BaseModel } from '../../common/models/base.model';
import { ILookup, ILookupCreation } from './lookup.interface';

@Table({ tableName: 'lookups', paranoid: true })
export class LookupModel extends BaseModel<ILookup, ILookupCreation> implements ILookup {
  // Add column names here to hide them from API responses, e.g. ['password']
  protected static protectedAttributes: string[] = [];

  @Column({ type: DataType.STRING(150), allowNull: false })
  declare name: string;

  @Column({ type: DataType.STRING(150), allowNull: false, unique: true })
  declare identifier: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare description: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  @DeletedAt
  @Column({ type: DataType.DATE, field: 'deleted_at' })
  declare deleted_at: Date | null;
}
