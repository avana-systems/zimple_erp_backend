import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/**
 * Next document number `<PREFIX>/<FY>/<00001>`, running per table and financial year.
 * Call after nextBusinessCode (which locks the business row) so numbers are race free.
 */
export async function nextDocNo(
  sequelize: Sequelize,
  transaction: Transaction,
  table: `${string}.${string}`,
  businessId: string,
  financialYearId: string,
  prefix: string,
  fyLabel: string,
): Promise<string> {
  const [schema, name] = table.split('.');

  if (![schema, name].every((p) => IDENTIFIER.test(p))) throw new Error(`nextDocNo: invalid table ${table}`);

  const [{ next }] = await sequelize.query<{ next: number }>(
    `SELECT count(*)::int + 1 AS next FROM ${schema}.${name} WHERE business_id = $1 AND financial_year_id = $2`,
    { bind: [businessId, financialYearId], type: QueryTypes.SELECT, transaction },
  );

  return `${prefix}/${fyLabel}/${String(next).padStart(5, '0')}`;
}
