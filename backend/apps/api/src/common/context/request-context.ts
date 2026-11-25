import { AsyncLocalStorage } from 'node:async_hooks';
import type { Response } from 'express';

interface RequestStore {
  requestId: string;
  dbQueries: number;
}

const storage = new AsyncLocalStorage<RequestStore>();

export const runInRequestContext = <T>(requestId: string, fn: () => T): T => storage.run({ requestId, dbQueries: 0 }, fn);
export const currentRequestId = (): string | undefined => storage.getStore()?.requestId;
export const currentQueryCount = (): number => storage.getStore()?.dbQueries ?? 0;
export const countDbQuery = (): void => {
  const store = storage.getStore();
  if (store) store.dbQueries += 1;
};

/** Headers every response carries: a trace id, and (outside production) the number of SQL queries it cost. */
export function setDiagnosticHeaders(res: Response, includeQueryCount: boolean): void {
  const id = currentRequestId();
  if (id && !res.headersSent) res.setHeader('X-Request-Id', id);
  if (includeQueryCount && !res.headersSent) res.setHeader('X-DB-Queries', String(currentQueryCount()));
}
