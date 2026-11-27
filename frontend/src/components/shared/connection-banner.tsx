'use client';

import { CloudOff, Wifi } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useOnline } from '@/hooks/use-online';
import { cn } from '@/lib/utils';

const MESSAGES = {
  guest: 'You are offline. The menu and your allergy filter still work, and orders are sent when you reconnect.',
  staff: 'You are offline. Screens show the last update received; changes wait until you reconnect.',
} as const;

const BACK_ONLINE_MS = 3000;

/** A strip under the header while the device is offline, and a short "back online" note when the connection returns. */
export function ConnectionBanner({ audience }: { audience: keyof typeof MESSAGES }) {
  const online = useOnline();
  const [recovered, setRecovered] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onOnline = () => {
      setRecovered(true);
      clearTimeout(timer);
      timer = setTimeout(() => setRecovered(false), BACK_ONLINE_MS);
    };
    window.addEventListener('online', onOnline);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (online && !recovered) return null;
  return (
    <div
      role="status"
      className={cn(
        'flex items-center justify-center gap-2 px-4 py-2 text-center text-sm font-medium print:hidden',
        online ? 'bg-emerald-600 text-white' : 'bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900',
      )}
    >
      {online ? <Wifi className="size-4 shrink-0" /> : <CloudOff className="size-4 shrink-0" />}
      {online ? 'Back online' : MESSAGES[audience]}
    </div>
  );
}
