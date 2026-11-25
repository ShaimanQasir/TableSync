import { STATUS_CODES } from 'node:http';
import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { ApiResponse } from '@tablesync/contracts';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';

export const RESPONSE_MESSAGE_KEY = 'response-message';

/** The one-line success message of a route. Every route must declare one (checked by `npm run check:routes`). */
export const Message = (text: string) => SetMetadata(RESPONSE_MESSAGE_KEY, text);

/** Lets a handler replace its declared message at run time (for example when an idempotent request is replayed). */
export const setResponseMessage = (res: Response, text: string): void => {
  res.locals['message'] = text;
};

const MAX_MESSAGE_LENGTH = 200;

/** Messages are always a single short line. */
export const oneLine = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, MAX_MESSAGE_LENGTH);

/**
 * Wraps every successful response in `{ status, success, message, data }`. `data` is whatever the handler returned,
 * or `[]` when it returned nothing. A 304 (cache hit) stays bodiless. It is registered first, so it runs after the HTTP
 * cache interceptor and the ETag is computed over the payload itself.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>();
    const declared = this.reflector.get<string | undefined>(RESPONSE_MESSAGE_KEY, context.getHandler());
    return next.handle().pipe(
      map((body: unknown) => {
        if (res.statusCode === 304) return body;
        const message = (res.locals['message'] as string | undefined) ?? declared ?? STATUS_CODES[res.statusCode] ?? 'OK';
        return { status: res.statusCode, success: res.statusCode < 400, message: oneLine(message), data: body ?? [] } satisfies ApiResponse;
      }),
    );
  }
}
