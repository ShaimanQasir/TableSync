/**
 * The duplicate-request guard. While a request is pending, asking for the identical request again (same method, URL and body)
 * returns the pending promise instead of sending a second one. A double tap, a re-render or two components asking for the same
 * data therefore produce exactly one network call; the entry is removed the moment the response (or failure) arrives.
 */
const pending = new Map<string, Promise<unknown>>();

/** Stable text for any JSON value: object keys are sorted so `{a,b}` and `{b,a}` are the same request. */
export function stableStringify(value: unknown): string {
  if (value === undefined) return '';
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );
}

export function once<T>(key: string, send: () => Promise<T>): Promise<T> {
  const existing = pending.get(key);
  if (existing) return existing as Promise<T>;
  const request = send().finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}
