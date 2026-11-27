import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { configureApi, http, type ApiHost } from './http';

const envelope = (status: number, message: string, data: unknown) => ({ status, success: status < 400, message, data });

function reply(status: number, message: string, data: unknown = [], headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(envelope(status, message, data)), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

let staffToken: string | null;
let host: ApiHost;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  staffToken = 'old-token';
  host = {
    baseUrl: '/v1',
    getStaffToken: () => staffToken,
    setStaffToken: vi.fn((token: string | null) => { staffToken = token; }),
    getGuestToken: () => 'guest-token',
    onStaffSessionEnded: vi.fn(),
    onGuestSessionEnded: vi.fn(),
    onSuccess: vi.fn(),
    onError: vi.fn(),
  };
  configureApi(host);
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const calledPaths = () => fetchMock.mock.calls.map(([url]) => String(url));
const authHeader = (call: number) => (fetchMock.mock.calls[call]?.[1] as RequestInit).headers as Record<string, string>;

describe('http client: the response envelope', () => {
  it('returns the data of a successful call and sends the right credentials', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, 'Floor map loaded', { areas: [] }));
    expect(await http.get('/floor', { auth: 'staff' })).toEqual({ areas: [] });
    expect(authHeader(0).Authorization).toBe('Bearer old-token');
  });

  it('uses the guest token for guest calls and none for public ones', async () => {
    fetchMock.mockImplementation(async () => reply(200, 'ok', {}));
    await http.get('/guest/session', { auth: 'guest' });
    await http.get('/reference', { auth: 'none' });
    expect(authHeader(0).Authorization).toBe('Bearer guest-token');
    expect(authHeader(1).Authorization).toBeUndefined();
  });

  it('turns an error envelope into an ApiError with the code from the X-Error-Code header and the field issues from data', async () => {
    const issues = [{ path: 'body.email', message: 'Invalid email' }];
    fetchMock.mockResolvedValueOnce(reply(400, 'The request body is invalid', issues, { 'X-Error-Code': 'VALIDATION_FAILED' }));
    const error = await http.post('/auth/login', { auth: 'none', body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED', message: 'The request body is invalid', details: issues });
    expect((error as ApiError).fieldIssues).toEqual(issues);
    expect(host.onError).toHaveBeenCalledOnce();
  });

  it('reports Retry-After on a rate limit', async () => {
    fetchMock.mockResolvedValueOnce(reply(429, 'Too many requests', [], { 'X-Error-Code': 'RATE_LIMITED', 'Retry-After': '12' }));
    await expect(http.post('/guest/orders', { auth: 'guest', body: { a: 1 } })).rejects.toMatchObject({ code: 'RATE_LIMITED', retryAfterSec: 12 });
  });

  it('reports a network failure as retryable', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('failed to fetch'));
    const error = (await http.get('/x', { auth: 'none' }).catch((e: unknown) => e)) as ApiError;
    expect(error).toMatchObject({ code: 'NETWORK', status: 0 });
    expect(error.retryable).toBe(true);
  });

  it('rejects a body that is not the envelope (for example a proxy error page)', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(http.get('/x', { auth: 'none' })).rejects.toMatchObject({ status: 502, code: 'UNKNOWN' });
  });
});

describe('http client: success messages become toasts', () => {
  it('announces changes with the server message, but not reads', async () => {
    fetchMock.mockImplementation(async () => reply(201, 'Area created', { id: '1' }));
    await http.post('/areas', { auth: 'staff', body: { name: 'Patio' } });
    expect(host.onSuccess).toHaveBeenCalledWith('Area created');
    await http.get('/areas', { auth: 'staff' });
    expect(host.onSuccess).toHaveBeenCalledOnce();
  });

  it('stays silent when the caller says quiet', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, 'Recommendations ready', {}));
    await http.post('/guest/recommendations', { auth: 'guest', body: {}, quiet: true });
    expect(host.onSuccess).not.toHaveBeenCalled();
  });
});

describe('http client: duplicate request guard', () => {
  it('sends one network request for two identical calls made at the same time', async () => {
    let release!: () => void;
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { release = () => resolve(reply(200, 'Order sent', { id: 'o1' })); }));
    const body = { clientUuid: 'u1', items: [{ dishId: 'd1', quantity: 1 }] };
    const first = http.post('/guest/orders', { auth: 'guest', body });
    const second = http.post('/guest/orders', { auth: 'guest', body: { items: [{ quantity: 1, dishId: 'd1' }], clientUuid: 'u1' } });
    release();
    expect(await first).toEqual(await second);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(host.onSuccess).toHaveBeenCalledOnce();
  });

  it('sends both when the bodies differ', async () => {
    fetchMock.mockImplementation(async () => reply(200, 'ok', {}));
    await Promise.all([http.post('/calls', { auth: 'guest', body: { kind: 'WATER' } }), http.post('/calls', { auth: 'guest', body: { kind: 'BILL' } })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('allows the same request again after the response has arrived', async () => {
    fetchMock.mockImplementation(async () => reply(200, 'ok', {}));
    await http.post('/calls', { auth: 'guest', body: { kind: 'WATER' } });
    await http.post('/calls', { auth: 'guest', body: { kind: 'WATER' } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('http client: staff token renewal', () => {
  it('renews an expired token once, silently, and repeats the request', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(401, 'Sign in again', [], { 'X-Error-Code': 'UNAUTHENTICATED' }))
      .mockResolvedValueOnce(reply(200, 'Token refreshed', { accessToken: 'new-token' }))
      .mockResolvedValueOnce(reply(200, 'Floor map loaded', { areas: [] }));
    expect(await http.get('/branches/b1/floor', { auth: 'staff' })).toEqual({ areas: [] });
    expect(calledPaths()).toEqual(['/v1/branches/b1/floor', '/v1/auth/refresh', '/v1/branches/b1/floor']);
    expect(authHeader(2).Authorization).toBe('Bearer new-token');
    expect(host.onError).not.toHaveBeenCalled();
    expect(host.onStaffSessionEnded).not.toHaveBeenCalled();
  });

  it('shares one renewal between requests that expire together', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/v1/auth/refresh') return reply(200, 'Token refreshed', { accessToken: 'new-token' });
      return (fetchMock.mock.calls.filter(([u]) => u === url).length <= 1) ? reply(401, 'Expired', [], { 'X-Error-Code': 'UNAUTHENTICATED' }) : reply(200, 'ok', {});
    });
    await Promise.all([http.get('/a', { auth: 'staff' }), http.get('/b', { auth: 'staff' })]);
    expect(calledPaths().filter((p) => p === '/v1/auth/refresh')).toHaveLength(1);
  });

  it('ends the staff session when renewal fails', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(401, 'Sign in again', [], { 'X-Error-Code': 'UNAUTHENTICATED' }))
      .mockResolvedValueOnce(reply(401, 'Sign in again', [], { 'X-Error-Code': 'UNAUTHENTICATED' }));
    await expect(http.get('/branches/b1/floor', { auth: 'staff' })).rejects.toMatchObject({ status: 401 });
    expect(host.onStaffSessionEnded).toHaveBeenCalledOnce();
    expect(host.onError).not.toHaveBeenCalled();
  });

  it('keeps the staff session when renewal cannot reach the server', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(401, 'Sign in again', [], { 'X-Error-Code': 'UNAUTHENTICATED' }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(http.get('/branches/b1/floor', { auth: 'staff' })).rejects.toMatchObject({ code: 'NETWORK', status: 0 });
    expect(host.onStaffSessionEnded).not.toHaveBeenCalled();
    expect(host.setStaffToken).not.toHaveBeenCalled();
    expect(staffToken).toBe('old-token');
  });

  it('fails at once without sending anything while the device is offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    await expect(http.post('/guest/calls', { auth: 'guest', body: { kind: 'WATER' } })).rejects.toMatchObject({ code: 'NETWORK', retryable: true });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.onGuestSessionEnded).not.toHaveBeenCalled();
  });

  it('does not try to renew a reused refresh token', async () => {
    fetchMock.mockResolvedValueOnce(reply(401, 'Session revoked', [], { 'X-Error-Code': 'TOKEN_REUSED' }));
    await expect(http.get('/x', { auth: 'staff' })).rejects.toMatchObject({ code: 'TOKEN_REUSED' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(host.onStaffSessionEnded).toHaveBeenCalledOnce();
  });

  it('ends the guest session when the guest token is rejected', async () => {
    fetchMock.mockResolvedValueOnce(reply(401, 'Sign in again', [], { 'X-Error-Code': 'UNAUTHENTICATED' }));
    await expect(http.get('/guest/session', { auth: 'guest' })).rejects.toMatchObject({ status: 401 });
    expect(host.onGuestSessionEnded).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
