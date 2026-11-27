'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Logo } from '@/components/shared/logo';
import { HOME_BY_ROLE, ROUTES } from '@/config/routes';
import { parseRole, readMarker, STAFF_COOKIE } from '@/config/session-cookies';
import { useHydrated } from '@/hooks/use-hydrated';
import { useGuestStore } from '@/stores/guest-store';

/** The installed app's front door: a seated guest goes back to their menu, staff to their home screen, anyone else to the scanner. */
export function StartRedirect() {
  const router = useRouter();
  const hydrated = useHydrated(useGuestStore);
  useEffect(() => {
    if (!hydrated) return;
    const role = parseRole(readMarker(STAFF_COOKIE));
    const target = useGuestStore.getState().token ? ROUTES.guest.menu : role ? HOME_BY_ROLE[role] : ROUTES.scan;
    router.replace(target);
  }, [hydrated, router]);
  return (
    <main className="grid min-h-screen place-items-center" aria-busy="true">
      <Logo />
    </main>
  );
}
