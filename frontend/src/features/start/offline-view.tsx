'use client';

import { CloudOff, RefreshCw, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import { Backdrop } from '@/components/shared/backdrop';
import { Logo } from '@/components/shared/logo';
import { Button, buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/config/routes';
import { useHydrated } from '@/hooks/use-hydrated';
import { useOnline } from '@/hooks/use-online';
import { useGuestStore } from '@/stores/guest-store';

/**
 * Shown for a screen that was never saved on this device while there is no connection. It reloads by itself once the
 * connection returns, and a seated guest can go straight back to the menu, which always works offline.
 */
export function OfflineView() {
  const online = useOnline();
  const hydrated = useHydrated(useGuestStore);
  const seated = useGuestStore((s) => Boolean(s.token));

  useEffect(() => {
    if (online && window.location.pathname !== ROUTES.offline) window.location.reload();
  }, [online]);

  return (
    <main className="relative mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-6 text-center">
      <Backdrop />
      <Logo />
      <span className="grid size-16 place-items-center rounded-full bg-muted"><CloudOff className="size-8 text-muted-foreground" /></span>
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">You are offline</h1>
        <p className="text-muted-foreground">This screen needs a connection the first time. It opens by itself as soon as you are back online.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {hydrated && seated && (
          <Link href={ROUTES.guest.menu} className={buttonVariants()}><UtensilsCrossed /> Back to the menu</Link>
        )}
        <Button variant="outline" onClick={() => window.location.reload()}><RefreshCw /> Try again</Button>
      </div>
    </main>
  );
}
