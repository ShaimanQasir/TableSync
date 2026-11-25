import type { MemberRole } from '@tablesync/contracts';

/** Role sets used by the @Staff(...) decorator so routes read as policies. */
export const OWNER_ONLY: MemberRole[] = ['OWNER'];
export const MANAGEMENT: MemberRole[] = ['OWNER', 'MANAGER'];
export const FLOOR: MemberRole[] = ['OWNER', 'MANAGER', 'WAITER'];
export const KITCHEN_CREW: MemberRole[] = ['OWNER', 'MANAGER', 'KITCHEN'];
export const ALL_STAFF: MemberRole[] = ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN'];
