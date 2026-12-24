import { Transaction } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

class RollbackWithResult<T> extends Error {
  constructor(readonly value: T) {
    super('rollback');
  }
}

/**
 * Runs `work` inside a transaction that is always rolled back, and returns its result: "price it exactly as a save would,
 * write nothing" (previews). A managed transaction, so a dropped database connection re-runs it (see pg-resilience).
 */
export async function inRolledBackTransaction<T>(sequelize: Sequelize, work: (t: Transaction) => Promise<T>): Promise<T> {
  try {
    await sequelize.transaction(async (t) => {
      throw new RollbackWithResult(await work(t));
    });
  } catch (err) {
    if (err instanceof RollbackWithResult) return err.value as T;
    throw err;
  }

  throw new Error('inRolledBackTransaction: transaction committed unexpectedly');
}
