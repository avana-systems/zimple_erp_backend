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
  SequelizeConnectionError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Error' },
  SequelizeConnectionRefusedError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Connection Refused' },
  SequelizeHostNotFoundError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Host Not Found' },
  SequelizeAccessDeniedError: { status: HttpStatus.SERVICE_UNAVAILABLE, message: 'Database Access Denied' },
};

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
      this.logger.error(`${req.method} ${req.originalUrl} -> ${status} ${message}`, stack);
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
      const mapped = SEQUELIZE_ERROR_MAP[exception.name];

      if (mapped) {
        const errors = (exception as { errors?: { message: string }[] }).errors;

        return { ...mapped, details: mapped.details ?? errors?.map((e) => e.message).join(', ') };
      }
    }

    return { status: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Internal Server Error' };
  }
}
