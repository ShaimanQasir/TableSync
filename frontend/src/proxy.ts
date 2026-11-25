import { NextResponse, type NextRequest } from 'next/server';
import { canOpen, HOME_BY_ROLE, ROUTES } from '@/config/routes';
import { GUEST_COOKIE, parseRole, STAFF_COOKIE } from '@/config/session-cookies';

/**
 * Runs before a page renders and sends people to the right place without a flash of the wrong screen:
 *   - /staff/*  needs the staff marker cookie, and the role must be allowed on that page
 *   - /guest/*  needs the guest marker cookie (set when a QR code was scanned and the table joined)
 *   - /login    bounces signed-in staff to their home page
 * This is a convenience, not security: the cookies are hints and the backend authorises every request.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const role = parseRole(request.cookies.get(STAFF_COOKIE)?.value);
  const redirect = (to: string, next?: string) => {
    const url = new URL(to, request.url);
    if (next) url.searchParams.set('next', next);
    return NextResponse.redirect(url);
  };

  if (pathname.startsWith('/staff')) {
    if (!role) return redirect(ROUTES.login, pathname + search);
    if (!canOpen(role, pathname)) return redirect(HOME_BY_ROLE[role]);
  }
  if (pathname.startsWith('/guest') && !request.cookies.get(GUEST_COOKIE)) return redirect(ROUTES.home);
  if (pathname === ROUTES.login && role) return redirect(HOME_BY_ROLE[role]);
  return NextResponse.next();
}

export const config = { matcher: ['/staff/:path*', '/guest/:path*', '/login'] };
