import { Column, DataType, Default, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { EMPLOYMENT_TYPES, EmployeeStatus, GENDERS, IEmployeeMaster, IEmployeeMasterCreation } from './employee-master.interface';

/** mastercreations.employee_master — a staff member and their login (client EmployeeMaster). */
@Table({ schema: 'mastercreations', tableName: 'employee_master', version: true })
export class EmployeeMasterModel extends BusinessBaseModel<IEmployeeMaster, IEmployeeMasterCreation> implements IEmployeeMaster {
  protected static protectedAttributes = ['password_hash', 'bank_acc_num_enc', 'failed_login_count', 'locked_until'];

  @Column({ type: DataType.INTEGER, allowNull: false })
  declare employee_master_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare first_name: string;

  @Column(DataType.TEXT)
  declare middle_name: string | null;

  @Column(DataType.TEXT)
  declare last_name: string | null;

  @Column(DataType.STRING(15))
  declare mobile: string | null;

  @Column(DataType.STRING(15))
  declare whatsapp: string | null;

  @Column(DataType.CITEXT)
  declare email: string | null;

  @Column(DataType.DATEONLY)
  declare date_of_birth: string | null;

  @Column(DataType.TEXT)
  declare gender: (typeof GENDERS)[number] | null;

  @Column(DataType.TEXT)
  declare address: string | null;

  @Column(DataType.TEXT)
  declare city: string | null;

  @Column(DataType.STRING(6))
  declare pin: string | null;

  @Column(DataType.TEXT)
  declare current_address: string | null;

  @Column(DataType.TEXT)
  declare spouse_name: string | null;

  @Column(DataType.STRING(15))
  declare spouse_mobile_number: string | null;

  @Column(DataType.TEXT)
  declare father_name: string | null;

  @Column(DataType.STRING(15))
  declare father_mobile_number: string | null;

  @Column(DataType.TEXT)
  declare mother_name: string | null;

  @Column(DataType.STRING(15))
  declare mother_mobile_number: string | null;

  @Column({ type: DataType.CITEXT, allowNull: false })
  declare username: string;

  @Column(DataType.TEXT)
  declare password_hash: string | null;

  @Column(DataType.TEXT)
  declare bank_name: string | null;

  @Column(DataType.TEXT)
  declare bank_acc_name: string | null;

  @Column(DataType.BLOB)
  declare bank_acc_num_enc: Buffer | null;

  @Column(DataType.CHAR(4))
  declare bank_acc_last4: string | null;

  @Column(DataType.STRING(11))
  declare bank_ifsc_code: string | null;

  @Column(DataType.UUID)
  declare location_master_id: string | null;

  @Column(DataType.TEXT)
  declare department: string | null;

  @Column(DataType.TEXT)
  declare designation: string | null;

  @Column(DataType.TEXT)
  declare employment_type: (typeof EMPLOYMENT_TYPES)[number] | null;

  @Column(DataType.DATEONLY)
  declare joining_date: string | null;

  @Column(DataType.DATEONLY)
  declare exit_date: string | null;

  @Column(DataType.UUID)
  declare reporting_to_id: string | null;

  @Default(EmployeeStatus.Active)
  @Column({ type: DataType.TEXT, allowNull: false })
  declare status: EmployeeStatus;

  @Default(0)
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare failed_login_count: number;

  @Column(DataType.DATE)
  declare locked_until: Date | null;

  @Column(DataType.DATE)
  declare password_changed_at: Date | null;

  @Column(DataType.DATE)
  declare last_login_at: Date | null;

  declare version: number;
}
