'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { BranchSwitcher } from '@/components/layout/branch-switcher';
import { navFor, type NavItem } from '@/components/layout/staff-nav';
import { UserMenu } from '@/components/layout/user-menu';
import { ConnectionBanner } from '@/components/shared/connection-banner';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { ROUTES } from '@/config/routes';
import { useRealtime } from '@/hooks/use-realtime';
import { selectActiveRole, useAuthStore } from '@/stores/auth-store';
import { cn } from '@/lib/utils';

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === ROUTES.staff.floor ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
              active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary',
            )}
          >
            <Icon className="size-4.5" /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Sidebar on desktop, slide-over menu on phones and tablets, with the top bar (branch, theme, account) on both. */
export function StaffShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const role = useAuthStore(selectActiveRole);
  const token = useAuthStore((s) => s.accessToken);
  const items = navFor(role);
  useRealtime(token, 'staff');

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-screen print:hidden! flex-col gap-6 border-r bg-sidebar p-4 lg:flex">
        <Logo href={ROUTES.staff.floor} className="px-2" />
        <NavLinks items={items} />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex print:hidden items-center gap-2 border-b bg-background/80 px-4 py-3 backdrop-blur">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu />
          </Button>
          <BranchSwitcher />
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <ConnectionBanner audience="staff" />
        <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 p-4 sm:p-6">{children}</main>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 p-4">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Logo href={ROUTES.staff.floor} className="px-2" />
          <NavLinks items={items} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
