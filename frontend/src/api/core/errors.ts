import type { ApiFieldIssue, ErrorCode } from '@tablesync/contracts';

/** Every failed call, whether the server answered or the network did not, surfaces as this one error type. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The server's stable machine code (`X-Error-Code` header), or `NETWORK` / `UNKNOWN` when there was no answer. */
    readonly code: ErrorCode | 'NETWORK' | 'UNKNOWN',
    /** Field problems for a validation error, otherwise any extra details the server attached. */
    readonly details: unknown[] = [],
    readonly retryAfterSec?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field problems keyed by path, for showing under form inputs. */
  get fieldIssues(): ApiFieldIssue[] {
    return this.details.filter((d): d is ApiFieldIssue => typeof d === 'object' && d !== null && 'path' in d && 'message' in d);
  }

  /** Worth retrying (network problem, timeout or server fault); everything else is a final answer. */
  get retryable(): boolean {
    return this.code === 'NETWORK' || this.status === 408 || this.status >= 500;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;
