import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import {
  EmployeeDocumentKind,
  EmployeeDocumentType,
  IEmployeeDocument,
  IEmployeeDocumentCreation,
} from '../employee-master/employee-master.interface';

/** mastercreations.employee_document — KYC uploads (ID / address / bank proof) in private media storage. */
@Table({ schema: 'mastercreations', tableName: 'employee_document' })
export class EmployeeDocumentModel extends BusinessBaseModel<IEmployeeDocument, IEmployeeDocumentCreation> implements IEmployeeDocument {
  protected static protectedAttributes = ['storage_key'];

  @Column({ type: DataType.UUID, allowNull: false })
  declare employee_master_id: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare document_type: EmployeeDocumentType;

  @Column(DataType.TEXT)
  declare document_kind: EmployeeDocumentKind | null;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare storage_key: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare mime_type: string;

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare file_size: number;

  @Column(DataType.TEXT)
  declare original_name: string | null;
}
