import type { Request } from 'express';
import type { MemberRole } from '@tablesync/contracts';

export interface StaffPrincipal {
  kind: 'staff';
  userId: string;
  memberships: { restaurantId: string; role: MemberRole }[];
}

export interface GuestPrincipal {
  kind: 'guest';
  guestId: string;
  sessionId: string;
  sessionOpen: boolean;
}

export type Principal = StaffPrincipal | GuestPrincipal;

/** The restaurant (and branch) a request operates on, after tenant checks passed. */
export interface Scope {
  restaurantId: string;
  branchId: string | null;
  role: MemberRole;
}

export interface AuthedRequest extends Request {
  principal?: Principal;
  scope?: Scope;
}

export const roleIn = (principal: StaffPrincipal, restaurantId: string): MemberRole | undefined =>
  principal.memberships.find((m) => m.restaurantId === restaurantId)?.role;
