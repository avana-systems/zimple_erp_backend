import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/**
 * Next per-business running number for a `<table>_code` column (client convention, e.g. role_master_code).
 *
 * Locks the business_master row first, so concurrent creates for the same business queue up instead of
 * reading the same MAX. Must run inside the transaction that inserts the row; the table's
 * UNIQUE (business_id, <code column>) is the final guard.
 *
 * @example nextBusinessCode(sequelize, t, 'mastercreations.role_master', 'role_master_code', businessId)
 */
export async function nextBusinessCode(
  sequelize: Sequelize,
  transaction: Transaction,
  table: `${string}.${string}`,
  codeColumn: string,
  businessId: string,
): Promise<number> {
  const [schema, name] = table.split('.');

  if (![schema, name, codeColumn].every((part) => IDENTIFIER.test(part))) {
    throw new Error(`nextBusinessCode: invalid identifier in ${table}.${codeColumn}`);
  }

  await sequelize.query('SELECT id FROM mastercreations.business_master WHERE id = $1 FOR UPDATE', {
    bind: [businessId],
    transaction,
  });

  const [row] = await sequelize.query<{ next: number }>(
    `SELECT COALESCE(MAX(${codeColumn}), 0) + 1 AS next FROM ${schema}.${name} WHERE business_id = $1`,
    { bind: [businessId], type: QueryTypes.SELECT, transaction },
  );

  return Number(row?.next ?? 1);
}
