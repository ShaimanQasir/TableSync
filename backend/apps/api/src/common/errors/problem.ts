import { HttpException } from '@nestjs/common';
import { ERROR_CODES, type ApiFieldIssue, type ApiResponse, type ErrorCode } from '@tablesync/contracts';
import type { Response } from 'express';
import { Prisma } from '../../database/generated/client';
import { oneLine } from '../http/response-envelope';
import { AppError } from './app-error';

/** An error before it is rendered: HTTP status, stable machine code, one-line message and optional details. */
export interface Problem {
  status: number;
  code: ErrorCode;
  message: string;
  data: unknown[];
}

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: ERROR_CODES.VALIDATION_FAILED, 401: ERROR_CODES.UNAUTHENTICATED, 403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND, 408: ERROR_CODES.REQUEST_TIMEOUT, 409: ERROR_CODES.CONFLICT,
  413: ERROR_CODES.PAYLOAD_TOO_LARGE, 415: ERROR_CODES.UNSUPPORTED_MEDIA_TYPE, 429: ERROR_CODES.RATE_LIMITED,
};

const problem = (status: number, code: ErrorCode, message: string, data: unknown[] = []): Problem => ({ status, code, message, data });

/** Body-parser and other Express errors carry `status` and `type` (for example entity.parse.failed). */
const isHttpError = (err: unknown): err is { status: number; type?: string; message: string } =>
  typeof err === 'object' && err !== null && typeof (err as { status?: unknown }).status === 'number' &&
  (err as { status: number }).status >= 400 && (err as { status: number }).status < 500;

export function toProblem(error: unknown): Problem {
  if (error instanceof AppError) {
    const issues: ApiFieldIssue[] = error.issues;
    const details = issues.length > 0 ? issues : Object.keys(error.extra).length > 0 ? [error.extra] : [];
    return problem(error.status, error.code, error.message, details);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return problem(409, ERROR_CODES.CONFLICT, 'A record with these values already exists');
    if (error.code === 'P2003') return problem(422, ERROR_CODES.UNKNOWN_REFERENCE, 'A referenced record does not exist');
    if (error.code === 'P2025') return problem(404, ERROR_CODES.NOT_FOUND, 'Resource was not found');
  }
  if (error instanceof HttpException) {
    const status = error.getStatus();
    return problem(status, CODE_BY_STATUS[status] ?? ERROR_CODES.INTERNAL, error.message);
  }
  if (isHttpError(error)) {
    const parse = error.type === 'entity.parse.failed';
    return problem(error.status, parse ? ERROR_CODES.MALFORMED_JSON : (CODE_BY_STATUS[error.status] ?? ERROR_CODES.VALIDATION_FAILED), parse ? 'The request body is not valid JSON' : error.message);
  }
  return problem(500, ERROR_CODES.INTERNAL, 'An unexpected error occurred');
}

/** Writes the error in the same envelope as every success; the machine code travels in the X-Error-Code header. */
export function sendProblem(res: Response, p: Problem): void {
  if (res.headersSent) return;
  res.setHeader('X-Error-Code', p.code);
  res.status(p.status).json({ status: p.status, success: false, message: oneLine(p.message), data: p.data } satisfies ApiResponse<unknown[]>);
}
