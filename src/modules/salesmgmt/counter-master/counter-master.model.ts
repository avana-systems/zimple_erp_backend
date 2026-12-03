import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ICounterMaster, ICounterMasterCreation } from './counter-master.interface';

/** salesmgmt.counter_master — POS counters / tills of a location (SRD 3.20). */
@Table({ schema: 'salesmgmt', tableName: 'counter_master', version: true })
export class CounterMasterModel extends BusinessBaseModel<ICounterMaster, ICounterMasterCreation> implements ICounterMaster {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare counter_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare counter_name: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare location_master_id: string;

  @Column({ type: DataType.STRING(80), allowNull: true })
  declare counter_device_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare receipt_printer: string | null;

  @Column(DataType.TEXT)
  declare about: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
