import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ERROR_CODES } from '@tablesync/contracts';
import type { NextFunction, Request, Response } from 'express';
import { currentQueryCount, runInRequestContext } from '../context/request-context';
import { AppError } from '../errors/app-error';
import { sendProblem, toProblem } from '../errors/problem';
import type { AuthedRequest } from '../auth/principal';

const logger = new Logger('HTTP');
const REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Assigns a trace id (honouring a well-formed X-Request-Id), opens the async context and logs one line per request. */
export function requestContext(req: Request, res: Response, next: NextFunction): void {
  const supplied = req.header('x-request-id');
  const requestId = supplied && REQUEST_ID.test(supplied) ? supplied : randomUUID();
  res.setHeader('X-Request-Id', requestId);
  runInRequestContext(requestId, () => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const principal = (req as AuthedRequest).principal;
      logger.log(JSON.stringify({
        id: requestId, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode,
        ms: Number((process.hrtime.bigint() - started) / 1_000_000n), queries: currentQueryCount(),
        actor: principal ? `${principal.kind}:${principal.kind === 'staff' ? principal.userId : principal.guestId}` : undefined,
      }));
    });
    next();
  });
}

/** Refuses request bodies that are not JSON, before any handler sees them. */
export function jsonOnly(req: Request, res: Response, next: NextFunction): void {
  const hasBody = Number(req.headers['content-length'] ?? 0) > 0 || req.headers['transfer-encoding'] !== undefined;
  if (BODY_METHODS.has(req.method) && hasBody && !req.is('application/json')) {
    sendProblem(res, toProblem(new AppError(415, ERROR_CODES.UNSUPPORTED_MEDIA_TYPE, 'Request bodies must be application/json')));
    return;
  }
  next();
}

/** Body-parser failures (malformed JSON, payload too large) happen before Nest routing; answer them as problems too. */
export function bodyParserErrors(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (!err) return next();
  sendProblem(res, toProblem(err));
}
