import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Domain exception carrying optional structured `details`
 * (equivalent of the reference repo's HttpException(status, message, data)).
 */
export class AppException extends HttpException {
  constructor(
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details: unknown = null,
  ) {
    super({ message, details }, status);
  }
}
