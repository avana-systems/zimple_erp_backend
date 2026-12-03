import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IBinLocation, IBinLocationCreation } from './bin-location.interface';

/** inventorymgmt.bin_location — warehouse bins / shelves of a location (SRD 5.32). */
@Table({ schema: 'inventorymgmt', tableName: 'bin_location', version: true })
export class BinLocationModel extends BusinessBaseModel<IBinLocation, IBinLocationCreation> implements IBinLocation {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare bin_location_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare bin_code: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.STRING(30), allowNull: true })
  declare zone: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare aisle: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare rack: string | null;

  @Column({ type: DataType.STRING(20), allowNull: true })
  declare shelf: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
