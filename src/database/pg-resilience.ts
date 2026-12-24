import { Logger } from '@nestjs/common';
import { Socket } from 'net';
import { QueryTypes, Transaction, TransactionOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';

/**
 * Keeping the API working when a database connection drops (network blip, NAT / VPN timeout, RDS failover).
 *
 * 1. Detect a dead connection fast: TCP keepalive after a short idle (keepAliveSocketFactory) and a client-side query
 *    timeout that drops the connection (hardenPgClient). Before this a silently dropped socket hung a request ~3 min.
 * 2. Recover without the user noticing:
 *    - a query is re-run on a fresh connection when it certainly never reached the server, or when it is a read (isSafeToRetry);
 *    - a managed transaction (sequelize.transaction(cb)) is re-run from the start when its connection was lost before COMMIT
 *      was sent: the server has then rolled it back, so nothing ran twice (installTransactionRetry). A loss during COMMIT has
 *      an unknown outcome and is not retried. Transaction callbacks must therefore not do non-database side effects that cannot
 *      be repeated (HTTP calls, sending messages): keep those after the transaction, as the codebase does.
 * 3. Free what the dead connection held: a silently dropped session can stay "idle in transaction" on the server, holding its
 *    row / advisory locks (bill numbers) until idle_in_transaction_session_timeout; the retry would queue behind it. The app
 *    knows those sessions' pids and ends them before retrying (terminateAbandonedSessions).
 * Requests that still fail (database really unreachable) answer 503 with a DB_* code; clients retry those.
 */

const logger = new Logger('Database');
export const APPLICATION_NAME = 'zimple-backend';

/**
 * Sequelize forwards `keepAlive` to pg but not `keepAliveInitialDelayMillis` (OS default: first probe after 2 h), so the delay
 * is set on the socket here. libuv then probes every 1 s, 10 times: a dead idle socket errors ~delay + 10 s later.
 */
export function keepAliveSocketFactory(initialDelayMs: number): () => Socket {
  return () => {
    const socket = new Socket();
    // Applied once the socket connects; pg's own keepAlive stays off so it does not reset the delay to 0.
    socket.setKeepAlive(true, initialDelayMs);

    return socket;
  };
}

interface PgClientLike {
  query: (...args: unknown[]) => unknown;
  on: (event: 'error', cb: (err: Error & { code?: string }) => void) => void;
  connection?: { stream?: { destroy: (err?: Error) => void } };
  processID?: number;
}

/** Server sessions of connections this process gave up on; ended before a transaction is retried. */
const abandoned = new Set<number>();
/** When a connection last broke. A network failure rarely hits one socket: idle pooled connections opened before it are suspect. */
let lastLossAt = 0;
const CONNECTED_AT = Symbol('connectedAt');

/**
 * afterConnect hook. pg's `query_timeout` rejects the query but leaves the connection busy with it, and the pool would hand it
 * out again: the socket is destroyed instead, so Sequelize drops it. Every dropped connection is logged and its pid remembered.
 */
export function hardenPgClient(connection: unknown): void {
  const client = connection as PgClientLike & { [CONNECTED_AT]?: number };
  const query = client.query.bind(client);

  client[CONNECTED_AT] = Date.now();

  client.query = (...args: unknown[]) => {
    const last = args[args.length - 1];

    if (typeof last === 'function') {
      args[args.length - 1] = (err: Error | null, res: unknown) => {
        if (err?.message === 'Query read timeout') {
          logger.warn(`query got no answer within query_timeout; dropping connection (pid ${client.processID ?? '?'})`);
          client.connection?.stream?.destroy(err);
        }

        return (last as (e: Error | null, r: unknown) => void)(err, res);
      };
    }

    return query(...args);
  };

  client.on('error', (err) => {
    lastLossAt = Date.now();
    if (client.processID) abandoned.add(client.processID);
    logger.warn(`connection dropped (pid ${client.processID ?? '?'}): ${err.code ?? ''} ${err.message}`.trim());
  });
}

/**
 * Pool `validate` (checked each time an idle connection is handed out): Sequelize's own test (not failed / not closing), and not
 * opened before the last connection loss. After a network failure every older idle socket is likely dead too; handing one out
 * would cost a full query_timeout per request (and the retry's session cleanup would stall on it), so it is replaced instead.
 */
export function isUsableConnection(connection: unknown): boolean {
  const c = connection as { _invalid?: boolean; _ending?: boolean; [CONNECTED_AT]?: number };

  return !c._invalid && !c._ending && (c[CONNECTED_AT] ?? 0) >= lastLossAt;
}

type DbError = Error & {
  sql?: string;
  parent?: { code?: string; message?: string };
  original?: { code?: string };
};

/** The connection broke (as opposed to the statement failing): socket reset / closed / timed out, or never opened. */
export function isConnectionLost(err: unknown): boolean {
  if (!(err instanceof Error)) return false;

  const e = err as DbError;
  const code = e.parent?.code ?? e.original?.code ?? (e as { code?: string }).code;

  if (
    code &&
    ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', '57P01', '57P02', '57P03', '08006', '08003', '08001'].includes(code)
  ) {
    return true;
  }
  if (/not queryable|Connection terminated|Query read timeout|timeout expired/i.test(`${e.message} ${e.parent?.message ?? ''}`)) return true;

  return ['SequelizeConnectionError', 'SequelizeConnectionRefusedError', 'SequelizeConnectionTimedOutError', 'SequelizeHostNotReachableError'].includes(e.name);
}

const READ_ONLY = /^\s*(?:SELECT|WITH|SHOW|EXPLAIN)\b/i;
const HAS_WRITE = /\b(?:INSERT|UPDATE|DELETE|MERGE|nextval|setval|pg_advisory\w*|pg_terminate_backend)\b|\bFOR\s+(?:NO\s+KEY\s+)?(?:UPDATE|SHARE)\b/i;

/**
 * Sequelize query retry (each attempt takes a fresh pooled connection outside a transaction):
 * - the statement never reached the server: the pooled client had already failed, or no connection could be opened;
 * - or the connection broke during a read-only statement, which is harmless to run twice.
 * A write that lost its connection mid-statement may have run (and committed): not retried here.
 * Inside a transaction the attempt reuses the transaction's dead connection and fails again at once; the transaction-level
 * retry (installTransactionRetry) then re-runs the whole transaction.
 */
export function isSafeToRetry(err: Error): boolean {
  if (!isConnectionLost(err)) return false;

  const e = err as DbError;

  if (/not queryable/i.test(`${e.message} ${e.parent?.message ?? ''}`)) return true;
  if (['SequelizeConnectionError', 'SequelizeConnectionRefusedError', 'SequelizeConnectionTimedOutError', 'SequelizeHostNotReachableError'].includes(e.name))
    return true;

  return !!e.sql && READ_ONLY.test(e.sql) && !HAS_WRITE.test(e.sql);
}

/** Ends this app's own server sessions that were left behind by dropped connections (frees their locks). */
export async function terminateAbandonedSessions(sequelize: Sequelize): Promise<void> {
  if (abandoned.size === 0) return;

  const pids = [...abandoned];

  abandoned.clear();
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      // pg_terminate_backend stays in the select list of the outer query: it runs only on rows the subquery already filtered.
      // (In a WHERE clause Postgres may evaluate it before the other conditions, i.e. on any session.) OFFSET 0 keeps the
      // subquery from being flattened into the outer query.
      const ended = await sequelize.query<{ pid: number; ended: boolean }>(
        `SELECT s.pid, pg_terminate_backend(s.pid) AS ended
           FROM (SELECT pid FROM pg_stat_activity
                  WHERE pid = ANY($1::int[]) AND usename = current_user AND application_name = $2 AND pid <> pg_backend_pid()
                 OFFSET 0) s`,
        { bind: [pids, APPLICATION_NAME], type: QueryTypes.SELECT },
      );

      if (ended.length) logger.warn(`ended ${ended.length} abandoned database session(s): ${ended.map((r) => r.pid).join(', ')}`);

      return;
    } catch (err) {
      if (attempt === 2) {
        // Kept for the next retry; the server also ends them itself after idle_in_transaction_session_timeout.
        pids.forEach((pid) => abandoned.add(pid));
        logger.warn(`could not end abandoned sessions ${pids.join(', ')}: ${(err as Error).message}`);
      }
    }
  }
}

type TransactionFn = Sequelize['transaction'];

/**
 * Re-runs a managed transaction (sequelize.transaction(cb)) up to `maxAttempts` times when its connection was lost before
 * COMMIT. Unmanaged transactions (sequelize.transaction() without a callback) and nested ones (options.transaction: a
 * savepoint inside an outer transaction) are left alone: their caller owns the flow.
 */
const installed = new WeakSet<object>();

export function installTransactionRetry(sequelize: Sequelize, maxAttempts = 3): void {
  if (installed.has(sequelize)) return;
  installed.add(sequelize);

  const original = sequelize.transaction.bind(sequelize) as (options?: TransactionOptions, cb?: (t: Transaction) => Promise<unknown>) => Promise<unknown>;

  const wrapped = (optionsOrCb?: TransactionOptions | ((t: Transaction) => Promise<unknown>), maybeCb?: (t: Transaction) => Promise<unknown>) => {
    const options = typeof optionsOrCb === 'function' ? undefined : optionsOrCb;
    const cb = typeof optionsOrCb === 'function' ? optionsOrCb : maybeCb;

    if (!cb || options?.transaction) return original(options, cb);

    const attempt = async (n: number): Promise<unknown> => {
      let committing = false;

      try {
        return await original(options, async (t) => {
          const result = await cb(t);

          committing = true; // Sequelize sends COMMIT next: a failure from here on has an unknown outcome.

          return result;
        });
      } catch (err) {
        if (committing || n >= maxAttempts || !isConnectionLost(err)) throw err;

        logger.warn(`transaction lost its connection (${(err as Error).message}); retrying ${n + 1}/${maxAttempts}`);
        await new Promise((r) => setTimeout(r, 250 * 2 ** (n - 1)));
        await terminateAbandonedSessions(sequelize);

        return attempt(n + 1);
      }
    };

    return attempt(1);
  };

  sequelize.transaction = wrapped as unknown as TransactionFn;
}
