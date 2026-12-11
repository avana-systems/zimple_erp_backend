import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/**
 * Next per-business running number for a `<table>_code` column (client convention, e.g. role_master_code).
 *
 * Takes a transaction-scoped advisory lock per business + table first (lockBusinessTable), so concurrent creates
 * of that table for the same business queue up instead of reading the same MAX, while creates of other tables
 * (another counter's bill vs. a purchase entry) do not wait on each other. Must run inside the transaction that
 * inserts the row; the table's UNIQUE (business_id, <code column>) is the final guard.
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

  await lockBusinessTable(sequelize, transaction, table, businessId);

  const [row] = await sequelize.query<{ next: number }>(
    `SELECT COALESCE(MAX(${codeColumn}), 0) + 1 AS next FROM ${schema}.${name} WHERE business_id = $1`,
    { bind: [businessId], type: QueryTypes.SELECT, transaction },
  );

  return Number(row?.next ?? 1);
}

/**
 * Serialises numbering of one table for one business until the transaction ends (pg_advisory_xact_lock; re-entrant
 * in the same transaction). Replaces the old business_master row lock: SELECT … FOR UPDATE on the tenant row also
 * conflicted with the KEY SHARE lock every insert referencing the business takes, so code allocation waited on any
 * open write transaction of the business, and one stuck transaction froze numbering across every module.
 */
export async function lockBusinessTable(sequelize: Sequelize, transaction: Transaction, table: `${string}.${string}`, businessId: string): Promise<void> {
  await sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', { bind: [`code:${table}:${businessId}`], type: QueryTypes.SELECT, transaction });
}
