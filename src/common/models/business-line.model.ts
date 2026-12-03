import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, UpdatedAt } from 'sequelize-typescript';

/**
 * Base for document detail (line) tables: PK (business_id, id) + created/updated at.
 * Lines carry no created_by / updated_by — their header records who changed the document.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class BusinessLineModel<TAttributes extends {} = any, TCreation extends {} = TAttributes> extends Model<TAttributes, TCreation> {
  @PrimaryKey
  @Column(DataType.UUID)
  declare business_id: string;

  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @CreatedAt
  @Column({ type: DataType.DATE, field: 'created_at' })
  declare created_at: Date;

  @UpdatedAt
  @Column({ type: DataType.DATE, field: 'updated_at' })
  declare updated_at: Date;
}
