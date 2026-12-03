import { Column, DataType, Table } from 'sequelize-typescript';
import { BusinessBaseModel } from '../../../common/models/business-base.model';
import { IPurchaseFormula, IPurchaseFormulaCreation } from './purchase-formula.interface';

/** purchasemgmt.purchase_formula — pricing rules that derive sale rate / MRP from the purchase cost (SRD 4.11). */
@Table({ schema: 'purchasemgmt', tableName: 'purchase_formula', version: true })
export class PurchaseFormulaModel extends BusinessBaseModel<IPurchaseFormula, IPurchaseFormulaCreation> implements IPurchaseFormula {
  @Column({ type: DataType.INTEGER, allowNull: false })
  declare purchase_formula_code: number;

  @Column({ type: DataType.TEXT, allowNull: false })
  declare formula_name: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare basis: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare sale_rate_operation: string;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare sale_rate_value: string;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare mrp_operation: string | null;

  @Column({ type: DataType.DECIMAL(7, 4), allowNull: true })
  declare mrp_value: string | null;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare rounding: string;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare cap_at_mrp: boolean;

  @Column({ type: DataType.TEXT, allowNull: true })
  declare applies_to_type: string;

  @Column({ type: DataType.UUID, allowNull: true })
  declare applies_to_id: string | null;

  @Column({ type: DataType.INTEGER, allowNull: true })
  declare priority: number;

  @Column({ type: DataType.BOOLEAN, allowNull: true })
  declare is_active: boolean;

  declare version: number;
}
