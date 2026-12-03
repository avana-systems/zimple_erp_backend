import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessLineModel } from '../../../common/models/business-line.model';
import { IItemSerial, IItemSerialCreation } from './item-serial.interface';

/** inventorymgmt.item_serial — serial numbers of serial-tracked items and where each unit is (SRD 5.31). */
@Table({ schema: 'inventorymgmt', tableName: 'item_serial' })
export class ItemSerialModel extends BusinessLineModel<IItemSerial, IItemSerialCreation> implements IItemSerial {
  @Column({ type: DataType.UUID, allowNull: false })
  declare item_master_id: string;

  @Column({ type: DataType.UUID, allowNull: false })
  declare item_child_barcode_id: string;

  @Column({ type: DataType.STRING(80), allowNull: false })
  declare serial_no: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare location_master_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare status: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare in_source_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare in_source_doc_id: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare out_source_doc_type: string | null;

  @Column({ type: DataType.UUID, allowNull: true })
  declare out_source_doc_id: string | null;

  @Column({ type: DataType.DATEONLY, allowNull: true })
  declare warranty_until: string | null;
}
