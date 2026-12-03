import { Column, CreatedAt, DataType, Default, Model, PrimaryKey, UpdatedAt } from 'sequelize-typescript';

/**
 * Base for global (non-business) tables: UUID primary key + created_at / updated_at.
 * Subclasses list sensitive columns in `protectedAttributes` to strip them from JSON output
 * (replaces the reference repo's per-model PROTECTED_ATTRIBUTES + toJSON).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class BaseModel<TAttributes extends {} = any, TCreation extends {} = TAttributes> extends Model<
  TAttributes,
  TCreation
> {
  protected static protectedAttributes: string[] = [];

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

  toJSON<T extends TAttributes>(): T {
    const attributes = { ...this.get() } as Record<string, unknown>;
    const hidden = (this.constructor as typeof BaseModel).protectedAttributes;

    for (const key of hidden) {
      delete attributes[key];
    }

    return attributes as T;
  }
}
