import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { ConstitutionOfBusiness, ILegalEntityMaster, ILegalEntityMasterCreation } from './legal-entity-master.interface';

/** mastercreations.legal_entity_master — a company with its own books, PAN and GST registrations. */
@Table({ schema: 'mastercreations', tableName: 'legal_entity_master', version: true })
export class LegalEntityMasterModel
  extends BusinessBaseModel<ILegalEntityMaster, ILegalEntityMasterCreation>
  implements ILegalEntityMaster
{
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare legal_entity_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare legal_name: string;

  @Column(DataType.TEXT)
  declare trade_name: string | null;

  @Column(DataType.CHAR(10))
  declare pan: string | null;

  @Column(DataType.STRING(21))
  declare cin: string | null;

  @Column(DataType.TEXT)
  declare constitution_of_business: ConstitutionOfBusiness | null;

  @Default(true)
  @Column({ type: DataType.BOOLEAN, allowNull: false })
  declare is_active: boolean;

  declare version: number;
}
