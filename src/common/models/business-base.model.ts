import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, UpdatedAt } from 'sequelize-typescript';

/**
 * Base for business-owned tables (client convention: every such table carries `business_id`).
 *   PK (business_id, id)  +  created/updated at, by, version.
 *
 * Because the PK is composite, `findByPk` is not usable — always query with
 * `{ where: { business_id, id } }` so every read is business-scoped by construction.
 * Subclasses should set `@Table({ version: true })` to enable optimistic locking.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class BusinessBaseModel<TAttributes extends {} = any, TCreation extends {} = TAttributes> extends Model<
  TAttributes,
  TCreation
> {
  protected static protectedAttributes: string[] = [];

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

  @Column(DataType.UUID)
  declare created_by: string | null;

  @Column(DataType.UUID)
  declare updated_by: string | null;

  toJSON<T extends TAttributes>(): T {
    const attributes = { ...this.get() } as Record<string, unknown>;
    const hidden = (this.constructor as typeof BusinessBaseModel).protectedAttributes;

    for (const key of hidden) {
      delete attributes[key];
    }

    return attributes as T;
  }
}
