import { ApiResponse } from '@nestjs/swagger';

/**
 * Documents a success response in the `{ success: true, data }` envelope added by
 * TransformResponseInterceptor, with `data` as the example.
 */
export const ApiDataResponse = (status: number, description: string, data: unknown) =>
  ApiResponse({ status, description, schema: { example: { success: true, data } } });

/**
 * Documents an error response as AllExceptionsFilter sends it:
 * `{ success: false, statusCode, message, details }`. `codes` lists the possible `details.code` values.
 * Swagger keeps one entry per status, so a 400 also covers ValidationPipe failures
 * (`message: 'Validation Failure'`, `details`: one message per invalid field).
 */
export const ApiErrorResponse = (status: number, codes: string[], example: { message: string; details?: unknown }) =>
  ApiResponse({
    status,
    description: [
      status === 400 && "'Validation Failure' with field messages in details",
      codes.length && `details.code: ${codes.join(' | ')}`,
    ]
      .filter(Boolean)
      .join('; or ') || example.message,
    schema: { example: { success: false, statusCode: status, ...example } },
  });
