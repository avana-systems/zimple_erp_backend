import { StreamableFile } from '@nestjs/common';
import { D } from './money.util';

/** Shared helpers of the register screens (sales quotation / proforma / order, purchase order, …): periods, change %, CSV export. */

export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** Period to compare against: the previous calendar month(s) for whole-month ranges ("This Month"), otherwise the same number of days just before. */
export const previousPeriod = (from: string, to: string) => {
  const end = addDays(to, 1);

  if (from.endsWith('-01') && end.endsWith('-01')) {
    const months = (Number(end.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(from.slice(5, 7));
    const start = new Date(Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1 - months, 1)).toISOString().slice(0, 10);

    return { from: start, to: addDays(from, -1) };
  }

  return { from: addDays(from, -(daysBetween(from, to) + 1)), to: addDays(from, -1) };
};

/** "+6.7%": change of now over before (1 dp); null when there is nothing to compare with. */
export const pctChange = (now: number | string, before: number | string) => (D(before).isZero() ? null : D(now).minus(before).div(before).times(100).toDecimalPlaces(1).toFixed(1));

/** "Export Excel": rows as a CSV Excel opens directly (UTF-8 with BOM so ₹ and names survive). */
export function csvFile(header: string[], rows: unknown[][], filename: string): StreamableFile {
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);

    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = `﻿${[header.map(cell).join(','), ...rows.map((r) => r.map(cell).join(','))].join('\r\n')}\r\n`;

  return new StreamableFile(Buffer.from(csv, 'utf8'), { type: 'text/csv; charset=utf-8', disposition: `attachment; filename="${filename}"` });
}
