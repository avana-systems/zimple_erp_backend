import { QueryTypes } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { PaginationResponse } from '../dto/pagination-response.dto';

/** Small builder for raw-SQL filters: `where.add('x = ?', value)` binds $n (skipped when value is empty). */
export class SqlWhere {
  readonly parts: string[] = [];
  readonly bind: unknown[];

  constructor(first: string, ...initial: unknown[]) {
    this.parts.push(first);
    this.bind = [...initial];
  }

  /** Adds a condition; every `?` becomes the same new bind parameter. */
  add(sql: string, value: unknown): this {
    if (value === undefined || value === null || value === '') return this;
    this.bind.push(value);
    this.parts.push(sql.replace(/\?/g, `$${this.bind.length}`));

    return this;
  }

  raw(sql: string): this {
    this.parts.push(sql);

    return this;
  }

  get sql(): string {
    return this.parts.join(' AND ');
  }
}

/** Runs `sql` (without ORDER/LIMIT) as a paginated query. */
export async function sqlPage<T extends object>(
  sequelize: Sequelize,
  sql: string,
  bind: unknown[],
  orderBy: string,
  page: number,
  pageSize: number,
): Promise<PaginationResponse<T>> {
  const [{ total }] = await sequelize.query<{ total: number }>(`SELECT count(*)::int AS total FROM (${sql}) t`, { bind, type: QueryTypes.SELECT });
  const rows = await sequelize.query<T>(`${sql} ORDER BY ${orderBy} LIMIT ${Number(pageSize)} OFFSET ${(Number(page) - 1) * Number(pageSize)}`, {
    bind,
    type: QueryTypes.SELECT,
  });

  return PaginationResponse.of(rows, total, page, pageSize);
}
