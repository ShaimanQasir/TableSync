import { ERROR_CODES, type ApiFieldIssue, type ErrorCode } from '@tablesync/contracts';

/** A business error that maps to one HTTP status and one stable machine code. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    detail: string,
    readonly extra: Record<string, unknown> = {},
    readonly issues: ApiFieldIssue[] = [],
  ) {
    super(detail);
  }
}

export const badRequest = (detail: string, issues: ApiFieldIssue[] = []) =>
  new AppError(400, ERROR_CODES.VALIDATION_FAILED, detail, {}, issues);
export const unauthenticated = (detail = 'Authentication is required') => new AppError(401, ERROR_CODES.UNAUTHENTICATED, detail);
export const forbidden = (detail = 'You do not have permission to do this') => new AppError(403, ERROR_CODES.FORBIDDEN, detail);
export const notFound = (what = 'Resource') => new AppError(404, ERROR_CODES.NOT_FOUND, `${what} was not found`);
export const conflict = (code: ErrorCode, detail: string, extra: Record<string, unknown> = {}) => new AppError(409, code, detail, extra);
export const unprocessable = (code: ErrorCode, detail: string, extra: Record<string, unknown> = {}) =>
  new AppError(422, code, detail, extra);
