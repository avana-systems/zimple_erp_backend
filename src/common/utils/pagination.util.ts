import { FindOptions, Order, WhereOptions } from 'sequelize';
import { PaginationQueryDto } from '../dto/pagination-query.dto';

/**
 * Converts a PaginationQueryDto into Sequelize `findAndCountAll` options.
 * `sortableColumns` whitelists `sortBy` so callers cannot order by arbitrary input.
 */
export function buildFindOptions<T>(
  query: PaginationQueryDto,
  where: WhereOptions<T> = {},
  sortableColumns: string[] = ['created_at'],
): FindOptions<T> & { limit: number; offset: number } {
  const sortBy = query.sortBy && sortableColumns.includes(query.sortBy) ? query.sortBy : 'created_at';
  const order: Order = [[sortBy, query.sortOrder]];

  return {
    where,
    order,
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
  };
}
