import { ArgumentsHost, Catch, ExceptionFilter, Inject, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { currentRequestId, setDiagnosticHeaders } from '../context/request-context';
import { sendProblem, toProblem } from './problem';

/** Turns every thrown error into the standard response envelope (success false) with the code in X-Error-Code. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const body = toProblem(exception);
    if (body.status >= 500) {
      this.logger.error(`${currentRequestId()} ${req.method} ${req.originalUrl}`, exception instanceof Error ? exception.stack : String(exception));
    }
    setDiagnosticHeaders(res, this.config.NODE_ENV !== 'production');
    sendProblem(res, body);
  }
}
