import { describe, expect, it } from 'vitest';
import { canOpen, HOME_BY_ROLE, ROUTES } from './routes';
import { parseRole } from './session-cookies';

describe('role access to staff pages', () => {
  it('lets kitchen staff open only the kitchen and the menu board', () => {
    expect(canOpen('KITCHEN', ROUTES.staff.kitchen)).toBe(true);
    expect(canOpen('KITCHEN', ROUTES.staff.menu)).toBe(true);
    for (const path of [ROUTES.staff.floor, ROUTES.staff.orders, ROUTES.staff.calls, ROUTES.staff.tables, ROUTES.staff.reports, ROUTES.staff.team]) {
      expect(canOpen('KITCHEN', path)).toBe(false);
    }
  });

  it('keeps reports, team and QR cards away from waiters', () => {
    expect(canOpen('WAITER', ROUTES.staff.floor)).toBe(true);
    expect(canOpen('WAITER', ROUTES.staff.orders)).toBe(true);
    for (const path of [ROUTES.staff.reports, ROUTES.staff.team, ROUTES.staff.tables]) expect(canOpen('WAITER', path)).toBe(false);
  });

  it('gives owners and managers every page', () => {
    for (const role of ['OWNER', 'MANAGER'] as const) {
      for (const path of Object.values(ROUTES.staff)) expect(canOpen(role, path)).toBe(true);
    }
  });

  it('denies everything when signed out, and every role lands on a page it may open', () => {
    expect(canOpen(null, ROUTES.staff.floor)).toBe(false);
    for (const [role, home] of Object.entries(HOME_BY_ROLE)) expect(canOpen(role as keyof typeof HOME_BY_ROLE, home)).toBe(true);
  });
});

describe('session marker cookie', () => {
  it('reads a known role and treats anything else as signed out', () => {
    expect(parseRole('WAITER')).toBe('WAITER');
    expect(parseRole('ADMIN')).toBeNull();
    expect(parseRole(undefined)).toBeNull();
  });
});
