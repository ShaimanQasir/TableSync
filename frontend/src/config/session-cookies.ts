import { MEMBER_ROLES, type MemberRole } from '@tablesync/contracts';

/**
 * Marker cookies the proxy (middleware) reads to redirect early. They only say "someone signed in", never carry a secret:
 * the real credentials are the access token in memory, the httpOnly refresh cookie, and the guest token, and the backend checks every call.
 */
export const STAFF_COOKIE = 'ts_staff';
export const GUEST_COOKIE = 'ts_guest';

const MAX_AGE_SEC = 60 * 60 * 24 * 30;

export function writeMarker(name: string, value: string | null): void {
  document.cookie = value === null
    ? `${name}=; Path=/; Max-Age=0; SameSite=Lax`
    : `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${MAX_AGE_SEC}; SameSite=Lax`;
}

/** Reads one marker cookie in the browser. */
export function readMarker(name: string): string | undefined {
  return document.cookie.split('; ').find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
}

/** The staff cookie carries the active role; anything unknown reads as signed out. */
export const parseRole = (value: string | undefined): MemberRole | null => {
  const role = value ? decodeURIComponent(value) : null;
  return (MEMBER_ROLES as readonly string[]).includes(role ?? '') ? (role as MemberRole) : null;
};
