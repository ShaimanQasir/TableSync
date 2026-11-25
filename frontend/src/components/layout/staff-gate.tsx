'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { canOpen, HOME_BY_ROLE, ROUTES } from '@/config/routes';
import { useRestoreStaffSession } from '@/hooks/use-staff-session';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';

/**
 * The client half of the route guard (the proxy is the server half). It restores the session after a reload, sends signed-out
 * people to the login page (returning them here afterwards), and moves anyone off a page their role may not open.
 */
export function StaffGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const status = useAuthStore((s) => s.status);
  const role = useAuthStore(selectActiveRole);
  useRestoreStaffSession();

  useEffect(() => {
    if (status === 'anonymous') router.replace(`${ROUTES.login}?next=${encodeURIComponent(pathname)}`);
    else if (status === 'signed-out') router.replace(ROUTES.login);
    else if (status === 'authenticated' && role && !canOpen(role, pathname)) router.replace(HOME_BY_ROLE[role]);
  }, [status, role, pathname, router]);

  if (status !== 'authenticated' || !role || !canOpen(role, pathname)) {
    return (
      <div className="grid min-h-screen place-items-center p-6" aria-busy="true">
        <div className="w-full max-w-sm space-y-3">
          <Skeleton className="h-10 w-40" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
