import type { MemberRole } from '@tablesync/contracts';

/** Every URL of the app in one place. Pages, links, redirects and the proxy all read from here. */
export const ROUTES = {
  home: '/',
  login: '/login',
  /** The in-app scanner for the QR code on a table. */
  scan: '/scan',
  /** Where the installed app opens: it forwards to the screen of whoever is using it. */
  start: '/start',
  /** Shown by the offline worker for a screen that was never saved. */
  offline: '/offline',
  staff: {
    floor: '/staff',
    orders: '/staff/orders',
    kitchen: '/staff/kitchen',
    calls: '/staff/calls',
    menu: '/staff/menu',
    tables: '/staff/tables',
    reports: '/staff/reports',
    team: '/staff/team',
  },
  guest: {
    menu: '/guest/menu',
    orders: '/guest/orders',
    bill: '/guest/bill',
    help: '/guest/help',
    play: '/guest/play',
  },
  /** What a table's QR code points at. */
  tableEntry: (restaurantSlug: string, qrToken: string) => `/r/${restaurantSlug}/t/${qrToken}`,
} as const;

const ALL: readonly MemberRole[] = ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN'];
const FRONT: readonly MemberRole[] = ['OWNER', 'MANAGER', 'WAITER'];
const BOSS: readonly MemberRole[] = ['OWNER', 'MANAGER'];

/** Which roles may open which staff page. The proxy blocks the rest, and the sidebar hides them. */
export const STAFF_ACCESS: Record<string, readonly MemberRole[]> = {
  [ROUTES.staff.floor]: FRONT,
  [ROUTES.staff.orders]: FRONT,
  [ROUTES.staff.calls]: FRONT,
  [ROUTES.staff.kitchen]: ALL,
  [ROUTES.staff.menu]: ALL,
  [ROUTES.staff.tables]: BOSS,
  [ROUTES.staff.reports]: BOSS,
  [ROUTES.staff.team]: BOSS,
};

/** The page each role lands on after signing in. */
export const HOME_BY_ROLE: Record<MemberRole, string> = {
  OWNER: ROUTES.staff.floor,
  MANAGER: ROUTES.staff.floor,
  WAITER: ROUTES.staff.floor,
  KITCHEN: ROUTES.staff.kitchen,
};

/** Owners and managers change the menu, the floor plan and the team. */
export const isManager = (role: MemberRole | null): boolean => role !== null && BOSS.includes(role);

export const canOpen = (role: MemberRole | null, path: string): boolean => (role ? (STAFF_ACCESS[path]?.includes(role) ?? true) : false);
