'use client';

import { ArrowRight, DoorClosed, QrCode, RefreshCw, ScanLine, UtensilsCrossed } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { Backdrop } from '@/components/shared/backdrop';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { Logo } from '@/components/shared/logo';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { CodeForm } from '@/features/guest/entry/code-form';
import { useJoinTable, useTableEntry } from '@/features/guest/entry/use-table-entry';
import { ROUTES } from '@/config/routes';
import { useHydrated } from '@/hooks/use-hydrated';
import { useTableLanding } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';
import type { TableLanding } from '@/api';

/** What a scanned QR code opens: it takes the guest to the table's menu by itself. */
export function TableEntry({ slug, qrToken }: { slug: string; qrToken: string }) {
  const landing = useTableLanding(qrToken);
  const hydrated = useHydrated(useGuestStore);

  return (
    <main className="relative grid min-h-screen place-items-center px-4 py-10">
      <Backdrop />
      <FadeIn className="w-full max-w-md space-y-5">
        <div className="flex justify-center"><Logo /></div>
        {!hydrated ? (
          <Skeleton className="h-72 w-full rounded-2xl" />
        ) : (
          <QueryBoundary query={landing}>
            {(data) =>
              data.restaurant.slug === slug ? (
                <Arrival landing={data} qrToken={qrToken} path={ROUTES.tableEntry(slug, qrToken)} />
              ) : (
                <EmptyState icon={QrCode} title="This QR code doesn't match" description="Scan the code on your table again." />
              )
            }
          </QueryBoundary>
        )}
        <div className="flex justify-center">
          <Link href={ROUTES.scan} className={buttonVariants({ variant: 'ghost', size: 'sm' })}><ScanLine /> Scan a different code</Link>
        </div>
      </FadeIn>
    </main>
  );
}

function Arrival({ landing, qrToken, path }: { landing: TableLanding; qrToken: string; path: string }) {
  const step = useTableEntry(landing, path);
  const { join, isPending, error } = useJoinTable(qrToken);
  const started = useRef(false);

  useEffect(() => {
    if (step !== 'joining' || started.current) return;
    started.current = true;
    join();
  }, [step, join]);

  return (
    <Card className="shadow-xl shadow-primary/5">
      <CardHeader className="text-center">
        <CardDescription>{landing.restaurant.name} · {landing.branch.name}</CardDescription>
        <CardTitle className="text-3xl">Table {landing.table.label}</CardTitle>
      </CardHeader>
      <CardContent>
        {(step === 'checking' || (step === 'joining' && !error)) && <Seating />}
        {step === 'joining' && error && (
          <Choice text="We could not seat you just now. Check your connection and try again.">
            <LoadingButton size="lg" className="h-11 w-full text-base" loading={isPending} onClick={() => join()}><RefreshCw /> Try again</LoadingButton>
          </Choice>
        )}
        {step === 'confirm' && (
          <Choice text="Your last visit at this table has ended. Are you sitting here again?">
            <LoadingButton size="lg" className="h-11 w-full text-base" loading={isPending} onClick={() => join()}>Start a new order <ArrowRight /></LoadingButton>
          </Choice>
        )}
        {step === 'code' && <CodeForm pending={isPending} onSubmit={join} />}
        {step === 'closed' && (
          <EmptyState icon={DoorClosed} title="Waiting for your waiter" description="Ask a member of staff to open this table. This page updates by itself." />
        )}
      </CardContent>
    </Card>
  );
}

function Choice({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="space-y-4 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      {children}
    </div>
  );
}

/** The short moment between the scan and the menu. */
function Seating() {
  const reduced = useReducedMotion();
  return (
    <div className="flex flex-col items-center gap-5 py-4" role="status">
      <div className="relative grid size-28 place-items-center">
        {!reduced && [0, 1, 2].map((ring) => (
          <motion.span key={ring} aria-hidden className="absolute inset-0 rounded-full border-2 border-primary" initial={{ scale: 0.4, opacity: 0.9 }} animate={{ scale: 1.35, opacity: 0 }} transition={{ duration: 1.5, repeat: Infinity, delay: ring * 0.45 }} />
        ))}
        <span className="grid size-20 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/40"><UtensilsCrossed className="size-9" /></span>
      </div>
      <p className="text-sm text-muted-foreground">Seating you and opening the menu…</p>
    </div>
  );
}
