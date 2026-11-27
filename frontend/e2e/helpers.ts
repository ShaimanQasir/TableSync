import { expect, type APIRequestContext, type Page } from '@playwright/test';

/**
 * Direct backend address for test setup. Against a deployment it is the same public origin (the proxy routes /v1 to the
 * API); set E2E_API_URL when the API under test runs on its own port.
 */
export const BACKEND_ORIGIN = process.env.E2E_API_URL ?? process.env.E2E_BASE_URL ?? 'http://localhost:3001';
export const BACKEND = `${BACKEND_ORIGIN}/v1`;
export const PASSWORD = 'Passw0rd!2026';
/** `qa` is a second waiter account: logins are rate limited per account, so tests can spread them out. */
export type DemoRole = 'owner' | 'manager' | 'waiter' | 'kitchen' | 'qa';

interface Envelope<T> { status: number; success: boolean; message: string; data: T }

/** A direct backend call, used to prepare and clean up test data without going through the UI. */
export async function api<T>(request: APIRequestContext, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, token?: string, data?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await request.fetch(`${BACKEND}${path}`, { method, headers, data: data === undefined ? undefined : JSON.stringify(data) });
  const body = (await response.json()) as Envelope<T>;
  expect(body.success, `${method} ${path}: ${body.message}`).toBe(true);
  return body.data;
}

const tokens = new Map<DemoRole, { token: string; at: number }>();
const TOKEN_REUSE_MS = 10 * 60_000;

/** Logins are rate limited (5 a minute per account), so one API token per role is reused for ten minutes. */
export async function tokenFor(request: APIRequestContext, role: DemoRole): Promise<string> {
  const cached = tokens.get(role);
  if (cached && Date.now() - cached.at < TOKEN_REUSE_MS) return cached.token;
  const { accessToken } = await api<{ accessToken: string }>(request, 'POST', '/auth/login', undefined, { email: `${role}@democafe.test`, password: PASSWORD });
  tokens.set(role, { token: accessToken, at: Date.now() });
  return accessToken;
}

/** A throwaway table with an open session, so tests never depend on or disturb the demo tables. */
export async function createLiveTable(request: APIRequestContext) {
  const manager = await tokenFor(request, 'manager');
  const me = await api<{ memberships: { restaurant: { id: string } }[] }>(request, 'GET', '/auth/me', manager);
  const restaurantId = me.memberships[0].restaurant.id;
  const [branch] = await api<{ id: string; name: string }[]>(request, 'GET', `/restaurants/${restaurantId}/branches`, manager);
  const floor = await api<{ areas: { id: string }[] }>(request, 'GET', `/branches/${branch.id}/floor`, manager);
  const label = `E${Date.now().toString().slice(-7)}`;
  const table = await api<{ id: string }>(request, 'POST', `/areas/${floor.areas[0].id}/tables`, manager, { label, seats: 4 });
  const qr = await api<{ qrToken: string }>(request, 'GET', `/tables/${table.id}/qr`, manager);
  const waiter = await tokenFor(request, 'waiter');
  const session = await api<{ id: string; joinCode: string }>(request, 'POST', `/tables/${table.id}/sessions`, waiter);
  return {
    label, tableId: table.id, qrToken: qr.qrToken, sessionId: session.id, joinCode: session.joinCode, restaurantSlug: 'demo-cafe',
    async cleanup() {
      await request.fetch(`${BACKEND}/sessions/${session.id}/close`, { method: 'POST', headers: { Authorization: `Bearer ${waiter}`, 'Content-Type': 'application/json' }, data: '{}' });
      await request.fetch(`${BACKEND}/tables/${table.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${manager}` } });
    },
  };
}


/** Signs in through the real login form. */
export async function signInThroughUi(page: Page, role: DemoRole): Promise<void> {
  await page.goto('/login');
  await fillLogin(page, role);
  await page.waitForURL(/\/staff/);
}

/** Types the demo credentials into the real login form and submits it. */
export async function fillLogin(page: Page, role: DemoRole): Promise<void> {
  await page.getByLabel('Email').fill(`${role}@democafe.test`);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
