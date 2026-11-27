'use client';

import { BellRing } from 'lucide-react';
import Link from 'next/link';
import { ROUTES } from '@/config/routes';
import { useGuestOrders } from '@/hooks/use-guest-data';

/** The meal always wins over the game: shown while any of this guest's dishes waits to be served. */
export function FoodReadyBanner() {
  const orders = useGuestOrders('mine');
  const ready = (orders.data?.items ?? []).some((order) => order.items.some((item) => item.state === 'READY'));
  if (!ready) return null;
  return (
    <Link href={ROUTES.guest.orders} role="status" className="sticky top-16 z-20 flex items-center gap-3 bg-brand px-4 py-3 text-sm font-semibold text-background">
      <BellRing className="size-5 shrink-0" />
      <span className="flex-1">Your food is ready</span>
      <span className="underline underline-offset-4">See order</span>
    </Link>
  );
}
