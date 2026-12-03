import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { GstRegistrationType, IGstRegistration, IGstRegistrationCreation } from './gst-registration.interface';

/** mastercreations.gst_registration — one GSTIN per state for a legal entity; e-invoice / e-way bill switches. */
@Table({ schema: 'mastercreations', tableName: 'gst_registration', version: true })
export class GstRegistrationModel extends BusinessBaseModel<IGstRegistration, IGstRegistrationCreation> implements IGstRegistration {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare gst_registration_code: number;

  @Column({ type: DataType.UUID, allowNull: false })
  declare legal_entity_master_id: string;

  @Column({ type: DataType.CHAR(15), allowNull: false })
  declare gstin: string;

  @Column({ type: DataType.CHAR(2), allowNull: false })
  declare state_code: string;

  @Default('regular')
  @Column({ type: DataType.TEXT, allowNull: false })
  declare registration_type: GstRegistrationType;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare einvoice_enabled: boolean;

  @Default(false)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare ewaybill_enabled: boolean;

  @Column({ type: DataType.DATEONLY, allowNull: false })
  declare effective_from: string;

  @Column(DataType.DATEONLY)
  declare effective_to: string | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
