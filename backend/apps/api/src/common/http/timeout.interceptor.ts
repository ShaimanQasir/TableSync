import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import { catchError, throwError, timeout, TimeoutError, type Observable } from 'rxjs';
import { AppError } from '../errors/app-error';

const REQUEST_TIMEOUT_MS = 20_000;

/** A request that runs longer than 20 seconds is answered with 408 instead of hanging the client. */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      timeout(REQUEST_TIMEOUT_MS),
      catchError((err: unknown) =>
        throwError(() => (err instanceof TimeoutError ? new AppError(408, ERROR_CODES.REQUEST_TIMEOUT, 'The request took too long') : err)),
      ),
    );
  }
}
