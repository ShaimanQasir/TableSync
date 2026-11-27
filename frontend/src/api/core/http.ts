import { ApiError } from './errors';
import { once, stableStringify } from './in-flight';
import type { ApiResponse } from '@tablesync/contracts';

/** What the client needs from the host app. The web app wires these to its stores; a mobile app wires them to secure storage. */
export interface ApiHost {
  /** Origin plus API prefix, e.g. `''` + `/v1` on the web (same origin through the Next.js rewrite) or `https://api.example.com/v1`. */
  baseUrl: string;
  getStaffToken(): string | null;
  setStaffToken(token: string | null): void;
  getGuestToken(): string | null;
  /** The staff session cannot be recovered (refresh failed or the token was reused): send the user to sign in. */
  onStaffSessionEnded(): void;
  /** The guest token was rejected: the table session is gone. */
  onGuestSessionEnded(): void;
  /** A change (POST, PUT, PATCH, DELETE) succeeded; `message` is the server's one-line success text. */
  onSuccess?(message: string): void;
  onError?(error: ApiError): void;
}

export type AuthMode = 'staff' | 'guest' | 'none';

export interface RequestOptions {
  auth: AuthMode;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  /** Do not report success or failure through `onSuccess` and `onError` (the caller shows its own feedback). */
  quiet?: boolean;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

const MESSAGE_NETWORK = 'Cannot reach the server. Check your connection and try again.';
const MESSAGE_OFFLINE = 'You are offline. Try again when you are connected.';
const MESSAGE_UNEXPECTED = 'The server sent an unexpected response.';

let host: ApiHost | undefined;

export function configureApi(next: ApiHost): void {
  host = next;
}

function config(): ApiHost {
  if (!host) throw new Error('configureApi() must be called before the first request');
  return host;
}

const buildUrl = (path: string, query: RequestOptions['query']): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined) params.set(key, String(value));
  const text = params.toString();
  return `${config().baseUrl}${path}${text ? `?${text}` : ''}`;
};

const isEnvelope = (value: unknown): value is ApiResponse<unknown> =>
  typeof value === 'object' && value !== null && 'status' in value && 'success' in value && 'message' in value && 'data' in value;

/** Sends one request and unwraps the `{ status, success, message, data }` envelope; every failure becomes an ApiError. */
async function send<T>(method: Method, path: string, options: RequestOptions, token: string | null): Promise<{ data: T; message: string }> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-Client-Platform': 'web', ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  // The device itself reports no connection: fail at once instead of waiting for a timeout.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError(MESSAGE_OFFLINE, 0, 'NETWORK');

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(MESSAGE_NETWORK, 0, 'NETWORK');
  }

  const parsed: unknown = await response.json().catch(() => undefined);
  if (!isEnvelope(parsed)) throw new ApiError(MESSAGE_UNEXPECTED, response.status, 'UNKNOWN');
  if (!parsed.success) {
    const code = (response.headers.get('X-Error-Code') ?? 'UNKNOWN') as ApiError['code'];
    const retryAfter = Number(response.headers.get('Retry-After'));
    throw new ApiError(parsed.message, parsed.status, code, Array.isArray(parsed.data) ? parsed.data : [], Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined);
  }
  return { data: parsed.data as T, message: parsed.message };
}

/**
 * Exchanges the httpOnly refresh cookie for a new access token. Concurrent callers share one request.
 * Resolves to null when the server refuses (the session is over). When the server cannot be reached it throws instead and
 * keeps the session: a kitchen tablet that loses Wi-Fi for a minute must not be signed out.
 */
export function refreshStaffToken(): Promise<string | null> {
  return once('refresh-staff-token', async () => {
    try {
      const { data } = await send<{ accessToken: string }>('POST', '/auth/refresh', { auth: 'none', body: {} }, null);
      config().setStaffToken(data.accessToken);
      return data.accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.retryable) throw error;
      config().setStaffToken(null);
      return null;
    }
  });
}

async function execute<T>(method: Method, path: string, options: RequestOptions): Promise<T> {
  const app = config();
  const tokenFor = () => (options.auth === 'staff' ? app.getStaffToken() : options.auth === 'guest' ? app.getGuestToken() : null);
  try {
    let result: { data: T; message: string };
    try {
      result = await send<T>(method, path, options, tokenFor());
    } catch (error) {
      // An expired access token is renewed once, silently, and the request is repeated.
      if (!(error instanceof ApiError) || error.status !== 401 || options.auth !== 'staff' || error.code === 'TOKEN_REUSED') throw error;
      // A refresh that could not reach the server throws its network error, which leaves the session alone.
      const fresh = await refreshStaffToken();
      if (!fresh) throw error;
      result = await send<T>(method, path, options, fresh);
    }
    if (method !== 'GET' && !options.quiet) app.onSuccess?.(result.message);
    return result.data;
  } catch (error) {
    const apiError = error instanceof ApiError ? error : new ApiError(MESSAGE_UNEXPECTED, 0, 'UNKNOWN');
    if (apiError.status === 401 && options.auth === 'staff') app.onStaffSessionEnded();
    if (apiError.status === 401 && options.auth === 'guest') app.onGuestSessionEnded();
    else if (!options.quiet && !(apiError.status === 401 && options.auth === 'staff')) app.onError?.(apiError);
    throw apiError;
  }
}

/**
 * The only way the app talks to the backend. Identical requests that are still pending are sent once (see in-flight.ts):
 * the second caller simply waits for the first caller's response.
 */
function request<T>(method: Method, path: string, options: RequestOptions): Promise<T> {
  const key = `${method} ${buildUrl(path, options.query)} ${options.auth} ${stableStringify(options.body)}`;
  return once(key, () => execute<T>(method, path, options));
}

export const http = {
  get: <T>(path: string, options: RequestOptions) => request<T>('GET', path, options),
  post: <T>(path: string, options: RequestOptions) => request<T>('POST', path, options),
  put: <T>(path: string, options: RequestOptions) => request<T>('PUT', path, options),
  patch: <T>(path: string, options: RequestOptions) => request<T>('PATCH', path, options),
  delete: <T>(path: string, options: RequestOptions) => request<T>('DELETE', path, options),
};
