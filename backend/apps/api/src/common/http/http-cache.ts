import { createHash } from 'node:crypto';
import { CallHandler, ExecutionContext, Injectable, NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { map, type Observable } from 'rxjs';

export const HTTP_CACHE_KEY = 'http-cache';

export interface HttpCacheOptions {
  visibility: 'public' | 'private';
  maxAgeSec: number;
  staleWhileRevalidateSec?: number;
}

/** Adds a content-hash ETag and Cache-Control to a GET route, and answers If-None-Match with 304 Not Modified. */
export const HttpCache = (options: HttpCacheOptions) => SetMetadata(HTTP_CACHE_KEY, options);

@Injectable()
export class HttpCacheInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.get<HttpCacheOptions | undefined>(HTTP_CACHE_KEY, context.getHandler());
    if (!options) return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    return next.handle().pipe(
      map((body) => {
        const etag = `W/"${createHash('sha1').update(JSON.stringify(body)).digest('base64url')}"`;
        const swr = options.staleWhileRevalidateSec ? `, stale-while-revalidate=${options.staleWhileRevalidateSec}` : '';
        res.setHeader('ETag', etag);
        res.setHeader('Cache-Control', `${options.visibility}, max-age=${options.maxAgeSec}${swr}`);
        res.vary('Accept-Language');
        if (req.header('if-none-match')?.split(',').map((t) => t.trim()).includes(etag)) {
          res.status(304);
          return undefined;
        }
        return body;
      }),
    );
  }
}
