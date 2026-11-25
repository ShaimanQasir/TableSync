'use client';

import { Receipt } from 'lucide-react';
import { BillSummary } from '@/components/shared/bill-summary';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { AfterMeal } from '@/features/guest/bill/after-meal';
import { ClaimItems } from '@/features/guest/bill/claim-items';
import { PayDialog } from '@/features/guest/bill/pay-dialog';
import { useGuestBills } from '@/hooks/use-guest-data';
import { humanize } from '@/lib/format';
import { useGuestStore } from '@/stores/guest-store';
import type { GuestBill } from '@/api';

export function BillView() {
  const bills = useGuestBills();
  const guestId = useGuestStore((s) => s.join?.guest.id ?? '');

  return (
    <>
      <PageHeader title="The bill" description="Tick what you had, then pay your own share." />
      <QueryBoundary query={bills}>
        {({ bills: list }) => {
          const bill = list.at(-1);
          if (!bill) return <EmptyState icon={Receipt} title="No bill yet" description="When you are ready to pay, ask your waiter to open the bill." />;
          return <CurrentBill key={bill.id} bill={bill} guestId={guestId} />;
        }}
      </QueryBoundary>
    </>
  );
}

function CurrentBill({ bill, guestId }: { bill: GuestBill; guestId: string }) {
  const mine = bill.mine;
  const iOwe = mine !== null && mine.outstandingMinor > 0;
  const iPaid = mine !== null && mine.dueMinor > 0 && mine.outstandingMinor === 0;
  const waitingOnStaff = mine !== null && mine.pendingMinor > 0;

  return (
    <div className="space-y-6">
      <ToneBadge tone={bill.status === 'PAID' ? 'success' : bill.status === 'LOCKED' ? 'warning' : 'info'}>{humanize(bill.status)}</ToneBadge>
      <ClaimItems bill={bill} guestId={guestId} />
      <BillSummary bill={bill} highlightGuestId={guestId} />
      {iOwe && bill.status === 'LOCKED' && !waitingOnStaff && <PayDialog billId={bill.id} dueMinor={mine.outstandingMinor} />}
      {iOwe && bill.status === 'OPEN' && <p className="text-center text-sm text-muted-foreground">Your waiter will lock the bill when everyone has chosen their dishes. Then you can pay.</p>}
      {waitingOnStaff && <p className="rounded-xl bg-amber-500/10 p-3 text-center text-sm text-amber-700 dark:text-amber-300" role="status">Waiting for a waiter to confirm your payment.</p>}
      {(iPaid || bill.status === 'PAID') && <AfterMeal billId={bill.id} />}
    </div>
  );
}
