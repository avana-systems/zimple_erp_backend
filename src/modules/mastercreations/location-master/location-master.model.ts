import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ILocationMaster, ILocationMasterCreation } from './location-master.interface';

/** mastercreations.location_master — a store, warehouse or office of a business (client LocationMaster). */
@Table({ schema: 'mastercreations', tableName: 'location_master', version: true })
export class LocationMasterModel extends BusinessBaseModel<ILocationMaster, ILocationMasterCreation> implements ILocationMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare location_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare location_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_type_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare legal_entity_master_id: string;

  @Column(DataType.UUID)
  declare gst_registration_id: string | null;

  @Column(DataType.CITEXT)
  declare email: string | null;

  @Column(DataType.STRING(15))
  declare phone: string | null;

  @Column(DataType.STRING(15))
  declare whatsapp: string | null;

  @Column(DataType.TEXT)
  declare address: string | null;

  @Column(DataType.TEXT)
  declare city: string | null;

  @Column(DataType.STRING(6))
  declare pin: string | null;

  @Column(DataType.TEXT)
  declare district: string | null;

  @Column({ type: DataType.CHAR(2), allowNull: false })
  declare state_code: string;

  @Default('India')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare country: string;

  @Column(DataType.TEXT)
  declare negative_stock_policy: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
