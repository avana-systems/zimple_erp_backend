import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { lockBusinessTable } from './business-code.util';

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/**
 * Next document number `<PREFIX>/<FY>/<00001>`, running per table and financial year.
 * Takes the same per business + table lock as nextBusinessCode, so numbers are race free in any call order.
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

  await lockBusinessTable(sequelize, transaction, table, businessId);

  const [{ next }] = await sequelize.query<{ next: number }>(
    `SELECT count(*)::int + 1 AS next FROM ${schema}.${name} WHERE business_id = $1 AND financial_year_id = $2`,
    { bind: [businessId, financialYearId], type: QueryTypes.SELECT, transaction },
  );

  return `${prefix}/${fyLabel}/${String(next).padStart(5, '0')}`;
}

/** The number nextDocNo would give now, without reserving it (shown as the draft bill number on screen). */
export async function peekDocNo(
  sequelize: Sequelize,
  table: `${string}.${string}`,
  businessId: string,
  financialYearId: string,
  prefix: string,
  fyLabel: string,
): Promise<string> {
  const [schema, name] = table.split('.');

  if (![schema, name].every((p) => IDENTIFIER.test(p))) throw new Error(`peekDocNo: invalid table ${table}`);

  const [{ next }] = await sequelize.query<{ next: number }>(
    `SELECT count(*)::int + 1 AS next FROM ${schema}.${name} WHERE business_id = $1 AND financial_year_id = $2`,
    { bind: [businessId, financialYearId], type: QueryTypes.SELECT },
  );

  return `${prefix}/${fyLabel}/${String(next).padStart(5, '0')}`;
}

interface SeriesTarget {
  /** schema.table */
  table: `${string}.${string}`;
  /** Column holding the number, e.g. purchase_entry_no. */
  column: string;
  businessId: string;
  prefix: string;
  fyLabel: string;
}

function seriesSql({ table, column }: SeriesTarget) {
  const [schema, name] = table.split('.');

  if (![schema, name, column].every((p) => IDENTIFIER.test(p))) throw new Error(`series: invalid target ${table}.${column}`);

  // Highest running number already issued in the series; gaps and rows that moved to another year do not matter.
  return `SELECT COALESCE(max(substring(${column} from '([0-9]+)$')::int), 0) + 1 AS next
            FROM ${schema}.${name} WHERE business_id = $1 AND ${column} LIKE $2`;
}

const seriesPattern = (t: SeriesTarget) => `${t.prefix.replace(/[\\%_]/g, '\\$&')}/${t.fyLabel.replace(/[\\%_]/g, '\\$&')}/%`;
const formatSeries = (t: SeriesTarget, next: number) => `${t.prefix}/${t.fyLabel}/${String(next).padStart(5, '0')}`;

/**
 * Next number `<PREFIX>/<FY>/<00001>` of a series stored in `column`, for documents that can be renumbered
 * (e.g. a draft re-dated into another financial year). Unlike nextDocNo it does not count rows, so a row
 * leaving the year never makes the next number collide with one already issued; a transaction-scoped
 * advisory lock per business + series makes it race free without the business row lock.
 */
export async function nextSeriesNo(sequelize: Sequelize, transaction: Transaction, target: SeriesTarget): Promise<string> {
  const sql = seriesSql(target);

  await sequelize.query('SELECT pg_advisory_xact_lock(hashtext($1))', {
    bind: [`series:${target.table}:${target.businessId}:${target.prefix}/${target.fyLabel}`],
    type: QueryTypes.SELECT,
    transaction,
  });

  const [{ next }] = await sequelize.query<{ next: number }>(sql, { bind: [target.businessId, seriesPattern(target)], type: QueryTypes.SELECT, transaction });

  return formatSeries(target, next);
}

/** The number nextSeriesNo would give now, without reserving it ("BILL NO: PINV/24-25/0895 (Draft)"). */
export async function peekSeriesNo(sequelize: Sequelize, target: SeriesTarget): Promise<string> {
  const [{ next }] = await sequelize.query<{ next: number }>(seriesSql(target), { bind: [target.businessId, seriesPattern(target)], type: QueryTypes.SELECT });

  return formatSeries(target, next);
}

/**
 * Financial year as printed in sales document numbers: "2026-27" → "26-27". Keeps INV/26-27/00001 within the
 * 16 characters the GST e-invoice portal (IRP) accepts as a document number (with a prefix of up to 4 characters).
 */
export function salesDocYear(fyLabel: string): string {
  const m = /^(?:\d{2})?(\d{2})-(\d{2})$/.exec(fyLabel.trim());

  return m ? `${m[1]}-${m[2]}` : fyLabel;
}
