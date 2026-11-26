'use client';

import { DoorClosed, QrCode, ScanLine } from 'lucide-react';
import Link from 'next/link';
import { Backdrop } from '@/components/shared/backdrop';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { Logo } from '@/components/shared/logo';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { JoinForm } from '@/features/guest/join-form';
import { ROUTES } from '@/config/routes';
import { useHydrated } from '@/hooks/use-hydrated';
import { useTableLanding } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';

/** What a scanned QR code opens: the table, and either "continue" (already joined) or the join form. */
export function TableEntry({ slug, qrToken }: { slug: string; qrToken: string }) {
  const landing = useTableLanding(qrToken);
  const hydrated = useHydrated(useGuestStore);
  const joinedTableId = useGuestStore((s) => (s.token ? s.join?.table.id : null));

  return (
    <main className="relative grid min-h-screen place-items-center px-4 py-10">
      <Backdrop />
      <FadeIn className="w-full max-w-md space-y-5">
        <div className="flex justify-center"><Logo /></div>
        {!hydrated ? (
          <Skeleton className="h-72 w-full rounded-2xl" />
        ) : (
          <QueryBoundary query={landing}>
            {(data) => {
              if (data.restaurant.slug !== slug) return <EmptyState icon={QrCode} title="This QR code doesn't match" description="Scan the code on your table again." />;
              const alreadyHere = joinedTableId === data.table.id;
              const waitingForStaff = !data.sessionOpen && !data.branch.selfOpenSessions;
              return (
                <Card className="shadow-xl shadow-primary/5">
                  <CardHeader>
                    <CardDescription>{data.restaurant.name} · {data.branch.name}</CardDescription>
                    <CardTitle className="text-2xl">Table {data.table.label}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {alreadyHere ? (
                      <div className="space-y-3">
                        <p className="text-sm text-muted-foreground">Welcome back. Your table is still open.</p>
                        <Link href={ROUTES.guest.menu} className={buttonVariants({ size: 'lg', className: 'h-11 w-full text-base' })}>Continue to the menu</Link>
                      </div>
                    ) : waitingForStaff ? (
                      <EmptyState icon={DoorClosed} title="Waiting for your waiter" description="Ask a member of staff to open this table, then scan again or refresh this page." />
                    ) : (
                      <JoinForm landing={data} qrToken={qrToken} entryPath={ROUTES.tableEntry(slug, qrToken)} />
                    )}
                  </CardContent>
                </Card>
              );
            }}
          </QueryBoundary>
        )}
        <div className="flex justify-center">
          <Link href={ROUTES.scan} className={buttonVariants({ variant: 'ghost', size: 'sm' })}><ScanLine /> Scan a different code</Link>
        </div>
      </FadeIn>
    </main>
  );
}
