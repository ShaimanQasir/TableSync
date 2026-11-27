'use client';

import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { ROUTES } from '@/config/routes';
import { useHydrated } from '@/hooks/use-hydrated';
import { useGuestStore } from '@/stores/guest-store';

/** Waits for the saved table session to load from the phone, and sends the guest to the scanner if it is gone or expired. */
export function GuestGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const hydrated = useHydrated(useGuestStore);
  const token = useGuestStore((s) => s.token);

  useEffect(() => {
    // Back to the scanner, not straight to the old table: a lost session must never seat a table by itself.
    if (hydrated && !token) router.replace(ROUTES.scan);
  }, [hydrated, token, router]);

  if (!hydrated || !token) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-6" aria-busy="true">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
      </div>
    );
  }
  return <>{children}</>;
}
