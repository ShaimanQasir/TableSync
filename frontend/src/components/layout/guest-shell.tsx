'use client';

import { BellRing, Gamepad2, Receipt, ScanLine, ScrollText, UtensilsCrossed } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConnectionBanner } from '@/components/shared/connection-banner';
import { CartBar } from '@/features/guest/menu/cart-sheet';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { buttonVariants } from '@/components/ui/button';
import { ROUTES } from '@/config/routes';
import { useOrderOutbox } from '@/hooks/use-order-outbox';
import { useRealtime } from '@/hooks/use-realtime';
import { cn } from '@/lib/utils';
import { useGuestStore } from '@/stores/guest-store';

const TABS = [
  { href: ROUTES.guest.menu, label: 'Menu', icon: UtensilsCrossed },
  { href: ROUTES.guest.orders, label: 'Orders', icon: ScrollText },
  { href: ROUTES.guest.bill, label: 'Bill', icon: Receipt },
  { href: ROUTES.guest.help, label: 'Requests', icon: BellRing },
  { href: ROUTES.guest.play, label: 'Play', icon: Gamepad2 },
] as const;

/** Phone layout: a slim header with the table, and a bottom tab bar for the four things a guest does. */
export function GuestShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const token = useGuestStore((s) => s.token);
  const join = useGuestStore((s) => s.join);
  useRealtime(token, 'guest');
  useOrderOutbox();
  // A branch can switch games off. A visit saved before games existed has no answer yet, which means they are on.
  const tabs = TABS.filter((tab) => tab.href !== ROUTES.guest.play || join?.branch.gamesEnabled !== false);

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-background/85 px-4 py-3 backdrop-blur">
        <Logo compact />
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-semibold">{join?.restaurant.name}</p>
          <p className="truncate text-xs text-muted-foreground">Table {join?.table.label}</p>
        </div>
        <div className="flex items-center">
          <Link href={ROUTES.scan} aria-label="Scan another table code" className={buttonVariants({ variant: 'ghost', size: 'icon' })}><ScanLine /></Link>
          <ThemeToggle />
        </div>
      </header>
      <ConnectionBanner audience="guest" />
      <main className="flex-1 space-y-5 px-4 pb-28 pt-5">{children}</main>
      {/* On every guest screen, so an order sent back by the restaurant is noticed wherever the guest is. */}
      <CartBar />
      <nav aria-label="Guest navigation" className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 backdrop-blur">
        <ul className={cn('mx-auto grid max-w-2xl', tabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4')}>
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <li key={href}>
                <Link href={href} aria-current={active ? 'page' : undefined} className={cn('flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted-foreground', active && 'text-brand')}>
                  <Icon className="size-5" /> {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
