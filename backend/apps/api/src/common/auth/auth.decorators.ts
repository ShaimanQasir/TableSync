import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { MemberRole } from '@tablesync/contracts';
import type { AuthedRequest, GuestPrincipal, Scope, StaffPrincipal } from './principal';

export const AUTH_KEY = 'auth-meta';
export const SCOPE_KEY = 'scope-meta';

export type AuthMeta =
  | { kind: 'public' }
  | { kind: 'staff'; roles: MemberRole[] }
  | { kind: 'guest'; requireOpenSession: boolean };

/** Resources whose owning restaurant (and branch) can be resolved from an id in the URL. */
export type ScopeKind =
  | 'restaurant' | 'branch' | 'area' | 'table' | 'session' | 'guest' | 'order' | 'orderItem'
  | 'call' | 'bill' | 'payment' | 'dish' | 'category' | 'station' | 'ingredient';

export interface ScopeMeta {
  kind: ScopeKind;
  param: string;
}

/** No authentication. */
export const Public = () => SetMetadata(AUTH_KEY, { kind: 'public' } satisfies AuthMeta);
/** Staff access token required; the user must hold one of `roles` (any role when empty). */
export const Staff = (...roles: MemberRole[]) => SetMetadata(AUTH_KEY, { kind: 'staff', roles } satisfies AuthMeta);
/** Guest session token required. Writes need an open session unless `requireOpenSession` is false. */
export const Guest = (requireOpenSession = true) =>
  SetMetadata(AUTH_KEY, { kind: 'guest', requireOpenSession } satisfies AuthMeta);
/** Resolves the tenant from a route param and enforces membership and role before the handler runs. */
export const Scoped = (kind: ScopeKind, param: string) => SetMetadata(SCOPE_KEY, { kind, param } satisfies ScopeMeta);

const fromRequest = <T>(pick: (req: AuthedRequest) => T) => (_: unknown, ctx: ExecutionContext): T =>
  pick(ctx.switchToHttp().getRequest<AuthedRequest>());

export const CurrentUser = createParamDecorator(fromRequest((r) => r.principal as StaffPrincipal));
export const CurrentGuest = createParamDecorator(fromRequest((r) => r.principal as GuestPrincipal));
export const CurrentScope = createParamDecorator(fromRequest((r) => r.scope as Scope));
