import { QueryTypes, Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/** Stock expiring within this many days of the bill date is flagged as near expiry ("short-dated"). */
export const NEAR_EXPIRY_DAYS = 30;

export type BatchIssueSeverity = 'error' | 'warning' | 'info';

export interface BatchIssue {
  code: string;
  severity: BatchIssueSeverity;
  message: string;
}

/** One received line as the batch check needs it. */
export interface BatchCheckInput {
  item_master_id: string;
  batch_no?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  item_child_mrp?: string | null;
  /** Received into an existing lot: the lot carries its own batch / dates, so only the lot is reported. */
  item_child_barcode_id?: string | null;
}

/** A lot already on file with the same item and batch number. */
export interface ExistingBatchLot {
  item_child_barcode_id: string;
  item_child_barcode: string;
  batch_no: string;
  mfg_date: string | null;
  expiry_date: string | null;
  item_child_mrp: string | null;
  item_child_purchase_rate: string;
  accounts_master_id: string | null;
  supplier_name: string | null;
  stock_qty: string;
}

export interface BatchCheckResult {
  item_master_id: string;
  item_name: string | null;
  item_is_batch_tracked: boolean;
  item_is_expiry_tracked: boolean;
  batch_no: string | null;
  /** verified: no issues; warning: can be saved, but look at the issues; invalid: saving will be refused. */
  status: 'verified' | 'warning' | 'invalid';
  /** Days from the bill date to expiry (negative when already expired). */
  shelf_life_days: number | null;
  issues: BatchIssue[];
  existing_lots: ExistingBatchLot[];
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * Date rules every received lot must meet (independent of the database): manufactured on or before the bill date,
 * expiry after manufacture, not expired on the bill date. These are refused when a GRN / bill is saved.
 */
export function receiptDateErrors(line: Pick<BatchCheckInput, 'mfg_date' | 'expiry_date'>, billDate: string): BatchIssue[] {
  const issues: BatchIssue[] = [];

  if (line.mfg_date && line.mfg_date > billDate) {
    issues.push({ code: 'INVALID_MFG_DATE', severity: 'error', message: `Manufacturing date ${line.mfg_date} is after the bill date ${billDate}` });
  }
  if (line.mfg_date && line.expiry_date && line.expiry_date <= line.mfg_date) {
    issues.push({ code: 'INVALID_EXPIRY_DATE', severity: 'error', message: `Expiry ${line.expiry_date} must be after manufacturing date ${line.mfg_date}` });
  }
  if (line.expiry_date && line.expiry_date < billDate) {
    issues.push({ code: 'EXPIRED_BATCH', severity: 'error', message: `Batch expired on ${line.expiry_date}, before the bill date ${billDate}` });
  }

  return issues;
}

/**
 * "Batch verified" checks of received lines, two queries for any number of lines:
 *  - errors: the date rules of receiptDateErrors();
 *  - warnings: batch / expiry missing on a tracked item, short-dated stock, the same batch already on file with another expiry;
 *  - info: the same batch on file with another MRP (it becomes a separate lot).
 * Existing lots of the same item + batch (case-insensitive) come back with their stock (at the location, when given).
 */
export async function checkReceiptBatches(
  sequelize: Sequelize,
  businessId: string,
  billDate: string,
  lines: BatchCheckInput[],
  locationId: string | null = null,
  transaction?: Transaction,
): Promise<BatchCheckResult[]> {
  if (!lines.length) return [];

  const itemIds = [...new Set(lines.map((l) => l.item_master_id))];
  const batched = lines.filter((l) => l.batch_no?.trim());
  const [items, lots] = await Promise.all([
    sequelize.query<{ id: string; item_name: string; item_is_batch_tracked: boolean; item_is_expiry_tracked: boolean }>(
      `SELECT id, item_name, item_is_batch_tracked, item_is_expiry_tracked FROM inventorymgmt.item_master WHERE business_id = $1 AND id = ANY($2::uuid[])`,
      { bind: [businessId, itemIds], type: QueryTypes.SELECT, transaction },
    ),
    batched.length
      ? sequelize.query<ExistingBatchLot & { item_master_id: string }>(
          `SELECT c.id AS item_child_barcode_id, c.item_master_id, c.item_child_barcode, c.batch_no, c.mfg_date, c.expiry_date,
                  c.item_child_mrp, c.item_child_purchase_rate, c.accounts_master_id, a.acc_name AS supplier_name,
                  COALESCE((SELECT sum(sr.item_qty) FROM inventorymgmt.stock_register sr
                             WHERE sr.business_id = c.business_id AND sr.item_child_barcode_id = c.id
                               AND ($4::uuid IS NULL OR sr.location_master_id = $4)), 0)::text AS stock_qty
             FROM inventorymgmt.item_child_barcode c
             LEFT JOIN accounts.accounts_master a ON a.business_id = c.business_id AND a.id = c.accounts_master_id
            WHERE c.business_id = $1
              AND (c.item_master_id, upper(c.batch_no)) IN (SELECT * FROM unnest($2::uuid[], $3::text[]))
            ORDER BY c.expiry_date NULLS LAST, c.created_at`,
          {
            bind: [businessId, batched.map((l) => l.item_master_id), batched.map((l) => l.batch_no!.trim().toUpperCase()), locationId],
            type: QueryTypes.SELECT,
            transaction,
          },
        )
      : Promise.resolve([]),
  ]);
  const itemById = new Map(items.map((i) => [i.id, i]));

  return lines.map((line) => {
    const item = itemById.get(line.item_master_id);
    const batchNo = line.batch_no?.trim() || null;
    const issues: BatchIssue[] = [];
    const existing = batchNo
      ? lots.filter((l) => l.item_master_id === line.item_master_id && l.batch_no.toUpperCase() === batchNo.toUpperCase()).map(({ item_master_id: _i, ...lot }) => lot)
      : [];

    if (!item) {
      issues.push({ code: 'ITEM_NOT_FOUND', severity: 'error', message: 'Item not found' });
    } else if (!line.item_child_barcode_id) {
      issues.push(...receiptDateErrors(line, billDate));

      if (item.item_is_batch_tracked && !batchNo) issues.push({ code: 'BATCH_REQUIRED', severity: 'warning', message: `${item.item_name} is batch-tracked: enter the batch number before posting` });
      if (item.item_is_expiry_tracked && !line.expiry_date) issues.push({ code: 'EXPIRY_REQUIRED', severity: 'warning', message: `${item.item_name} is expiry-tracked: enter the expiry date before posting` });

      if (line.expiry_date && line.expiry_date >= billDate && daysBetween(billDate, line.expiry_date) <= NEAR_EXPIRY_DAYS) {
        issues.push({ code: 'NEAR_EXPIRY', severity: 'warning', message: `Short-dated: expires in ${daysBetween(billDate, line.expiry_date)} day(s)` });
      }

      const otherExpiry = existing.find((l) => line.expiry_date && l.expiry_date && l.expiry_date !== line.expiry_date);

      if (otherExpiry) {
        issues.push({
          code: 'BATCH_EXPIRY_CONFLICT',
          severity: 'warning',
          message: `Batch ${batchNo} is already on file with expiry ${otherExpiry.expiry_date} (lot ${otherExpiry.item_child_barcode})`,
        });
      }

      const otherMrp = existing.find((l) => line.item_child_mrp && l.item_child_mrp && Number(l.item_child_mrp) !== Number(line.item_child_mrp));

      if (otherMrp) {
        issues.push({ code: 'BATCH_MRP_CHANGED', severity: 'info', message: `Batch ${batchNo} was received at MRP ₹${otherMrp.item_child_mrp}; a new MRP makes a separate lot` });
      }
    }

    const status: BatchCheckResult['status'] = issues.some((i) => i.severity === 'error')
      ? 'invalid'
      : issues.some((i) => i.severity === 'warning')
        ? 'warning'
        : 'verified';

    return {
      item_master_id: line.item_master_id,
      item_name: item?.item_name ?? null,
      item_is_batch_tracked: !!item?.item_is_batch_tracked,
      item_is_expiry_tracked: !!item?.item_is_expiry_tracked,
      batch_no: batchNo,
      status,
      shelf_life_days: line.expiry_date ? daysBetween(billDate, line.expiry_date) : null,
      issues,
      existing_lots: existing,
    };
  });
}
