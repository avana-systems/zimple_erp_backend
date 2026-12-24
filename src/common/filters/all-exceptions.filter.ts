import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';

interface ErrorShape {
  status: number;
  message: string;
  details?: unknown;
}

/** Maps Sequelize driver errors to HTTP responses (ported from reference error.middleware.ts). */
const SEQUELIZE_ERROR_MAP: Record<string, ErrorShape> = {
  SequelizeValidationError: { status: HttpStatus.BAD_REQUEST, message: 'Database Validation Error' },
  SequelizeUniqueConstraintError: {
    status: HttpStatus.CONFLICT,
    message: 'Duplicate Entry Error',
    details: 'A record with this information already exists',
  },
  SequelizeForeignKeyConstraintError: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Foreign Key Constraint Error',
    details: 'Referenced record does not exist',
  },
  // Could not open a connection (after the query retries): nothing ran, safe to retry.
  SequelizeConnectionError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Error', details: { code: 'DB_CONNECTION_FAILED' } },
  SequelizeConnectionRefusedError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Refused', details: { code: 'DB_CONNECTION_FAILED' } },
  SequelizeConnectionTimedOutError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Error', details: { code: 'DB_CONNECTION_FAILED' } },
  SequelizeHostNotReachableError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Error', details: { code: 'DB_CONNECTION_FAILED' } },
  // Every pooled connection stayed busy for the acquire timeout.
  SequelizeConnectionAcquireTimeoutError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database busy, please retry', details: { code: 'DB_POOL_EXHAUSTED' } },
  SequelizeHostNotFoundError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Host Not Found' },
  SequelizeAccessDeniedError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Access Denied' },
};

/**
 * Transient database failures, answered 503 so clients retry rather than treat them as a bug: the session timeouts
 * set in DatabaseModule (lock wait too long, connection idle inside a transaction: rolled back, nothing saved) and
 * a dropped connection (see the note on ECONNRESET).
 */
const RETRYABLE_SQLSTATES: Record<string, ErrorShape> = {
  '55P03': { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database busy, please retry', details: { code: 'DB_LOCK_TIMEOUT' } },
  '25P03': { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database busy, please retry', details: { code: 'DB_IDLE_TRANSACTION_TIMEOUT' } },
  '57014': { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database busy, please retry', details: { code: 'DB_STATEMENT_TIMEOUT' } },
  // The socket to the database dropped mid-request. An open transaction is rolled back by the server; a reset after
  // COMMIT may still have saved, so retries must be idempotent (POS bills: same client_bill_uuid returns the saved bill).
  ECONNRESET: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database connection lost, please retry', details: { code: 'DB_CONNECTION_LOST' } },
  EPIPE: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database connection lost, please retry', details: { code: 'DB_CONNECTION_LOST' } },
  ETIMEDOUT: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database connection lost, please retry', details: { code: 'DB_CONNECTION_LOST' } },
};

function sqlState(e: Error): string | undefined {
  const x = e as { parent?: { code?: unknown }; original?: { code?: unknown }; code?: unknown };
  const code = x.parent?.code ?? x.original?.code ?? x.code;

  return typeof code === 'string' ? code : undefined;
}

function describeCause(e: unknown): string {
  if (!(e instanceof Error)) return '';

  const parent = (e as { parent?: { message?: string } }).parent?.message;
  const code = sqlState(e);

  return ` | ${e.name}: ${e.message || '(no message)'}${parent && parent !== e.message ? ` | ${parent}` : ''}${code ? ` [${code}]` : ''}`;
}

/** Global error handler: every error leaves as `{ success: false, statusCode, message, details? }`. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const { status, message, details } = this.resolve(exception);
    const stack = exception instanceof Error ? exception.stack : undefined;

    if (status >= 500) {
      // Sequelize swaps the stack for a synthetic "Error at Query.run", so the cause is only in name / message / parent.
      this.logger.error(`${req.method} ${req.originalUrl} -> ${status} ${message}${describeCause(exception)}`, stack);
    } else {
      this.logger.warn(`${req.method} ${req.originalUrl} -> ${status} ${message}`);
    }

    res.status(status).json({
      success: false,
      statusCode: status,
      message,
      ...(details !== undefined && details !== null && { details }),
      path: req.originalUrl,
      timestamp: new Date().toISOString(),
      ...(process.env.NODE_ENV === 'development' && stack && { stack }),
    });
  }

  private resolve(exception: unknown): ErrorShape {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      if (typeof body === 'string') {
        return { status, message: body };
      }

      const { message, details } = body as { message?: string | string[]; details?: unknown };

      // ValidationPipe reports field errors as a string[] message
      if (Array.isArray(message)) {
        return { status, message: 'Validation Failure', details: message };
      }

      return { status, message: message ?? exception.message, details };
    }

    if (exception instanceof Error) {
      const busy = RETRYABLE_SQLSTATES[sqlState(exception) ?? ''];

      if (busy) return busy;

      // pg gives no code for a pooled client whose socket already failed ("Client has encountered a connection error and is not queryable"),
      // nor for its client-side query_timeout (no answer: dead socket, dropped by hardenPgClient).
      if (/connection error and is not queryable|Client was closed and is not queryable|Connection terminated|Query read timeout/i.test(`${exception.message} ${(exception as { parent?: { message?: string } }).parent?.message ?? ''}`)) {
        return RETRYABLE_SQLSTATES.ECONNRESET;
      }

      const mapped = SEQUELIZE_ERROR_MAP[exception.name];

      if (mapped) {
        const errors = (exception as { errors?: { message: string }[] }).errors;

        return { ...mapped, details: mapped.details ?? errors?.map((e) => e.message).join(', ') };
      }
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal Server Error' };
  }
}
