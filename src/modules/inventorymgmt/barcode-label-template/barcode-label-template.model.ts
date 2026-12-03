import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IBarcodeLabelTemplate, IBarcodeLabelTemplateCreation } from './barcode-label-template.interface';

/** inventorymgmt.barcode_label_template — label layouts for the barcode label designer (SRD 5.13). */
@Table({ schema: 'inventorymgmt', tableName: 'barcode_label_template', version: true })
export class BarcodeLabelTemplateModel extends BusinessBaseModel<IBarcodeLabelTemplate, IBarcodeLabelTemplateCreation> implements IBarcodeLabelTemplate {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare barcode_label_template_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare template_name: string;

  @Column({ type: DataType.DECIMAL(6, 2), allowNull: false })
  declare label_width_mm: string;

  @Column({ type: DataType.DECIMAL(6, 2), allowNull: false })
  declare label_height_mm: string;

  @Column({ type: DataType.SMALLINT, allowNull: true })
  declare columns_per_row: number;

  @Column({ type: DataType.DECIMAL(6, 2), allowNull: true })
  declare gap_mm: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare barcode_symbology: string;

  @Column({ type: DataType.JSONB, allowNull: false })
  declare layout: Record<string, unknown>;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_default: boolean;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  declare version: number;
}
