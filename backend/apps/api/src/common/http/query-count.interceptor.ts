import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { setDiagnosticHeaders } from '../context/request-context';

/** Outside production every response reports how many SQL queries it cost (X-DB-Queries): our N+1 detector. */
@Injectable()
export class QueryCountInterceptor implements NestInterceptor {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((body) => {
        setDiagnosticHeaders(res, this.config.NODE_ENV !== 'production');
        return body;
      }),
    );
  }
}
