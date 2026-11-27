'use client';

import { BellRing } from 'lucide-react';
import { isServiceRequest } from '@tablesync/contracts';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useCallActions, useCallInbox } from '@/hooks/use-staff-data';
import { formatTime, humanize, parsePrice } from '@/lib/format';
import type { StaffCall } from '@/api';

export function CallsBoard() {
  const { branchId } = useStaffContext();
  const [state, setState] = useState<'open' | 'all'>('open');
  const inbox = useCallInbox(branchId, state);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <>
      <PageHeader
        title="Service requests"
        description="Bring water, utensils and other extras promptly. Oldest requests come first. Claim a request, then mark it delivered and record any charge."
        actions={
          <Tabs value={state} onValueChange={(value) => setState(value as 'open' | 'all')}>
            <TabsList>
              <TabsTrigger value="open">Open</TabsTrigger>
              <TabsTrigger value="all">History</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <QueryBoundary query={inbox}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState icon={BellRing} title="No requests" description="Requests appear here as soon as a guest sends them." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(state === 'open' ? [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)) : items).map((call, index) => (
                <FadeIn key={call.id} index={index}>{branchId && <CallCard call={call} branchId={branchId} now={now} />}</FadeIn>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}

function CallCard({ call, branchId, now }: { call: StaffCall; branchId: string; now: number }) {
  const { claim, resolve } = useCallActions(branchId);
  const { restaurant } = useStaffContext();
  const [price, setPrice] = useState('0');
  const unitPriceMinor = call.quotedUnitPriceMinor ?? parsePrice(price);
  const service = isServiceRequest(call.kind);
  const valid = unitPriceMinor !== null && unitPriceMinor * call.quantity <= 1_000_000_000;
  const age = Math.max(0, Math.floor((now - new Date(call.createdAt).getTime()) / 60000));
  const resolved = call.resolvedAt !== null;
  return (
    <Card className={!resolved && age >= 2 ? 'border-amber-500/60 bg-amber-500/5' : undefined}>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">Table {call.tableLabel}</p>
            <p className="text-xs text-muted-foreground">{call.guest.displayName} · seat {call.guest.seatNo} · {formatTime(call.createdAt)}</p>
          </div>
          <ToneBadge tone={resolved ? 'success' : call.claimedAt ? 'info' : 'warning'}>{resolved ? call.unitPriceMinor !== null ? 'Delivered' : 'Resolved' : call.claimedAt ? 'On the way' : 'Waiting'}</ToneBadge>
        </div>
        <p className="text-sm font-medium">{call.quantity} × {call.itemName ?? (call.kind === 'CUTLERY' ? 'Extra utensils' : humanize(call.kind))}{call.note ? ` · “${call.note}”` : ''}</p>
        {!resolved && <p className="text-xs font-medium text-amber-700 dark:text-amber-300">{age < 1 ? 'Just requested' : `Requested ${age} min ago`} · Bring promptly</p>}
        {call.unitPriceMinor !== null && <p className="text-sm">{call.unitPriceMinor === 0 ? 'Complimentary' : <>Bill charge: <Money minor={call.quantity * call.unitPriceMinor} currency={restaurant?.currencyCode} /></>}</p>}
        {call.claimedBy && <p className="text-xs text-muted-foreground">Taken by {call.claimedBy.fullName}</p>}
        {!resolved && (
          <div className="space-y-3">
            {service && (call.quotedUnitPriceMinor !== null
              ? <p className="text-sm">{call.quotedUnitPriceMinor === 0 ? 'Free · complimentary item' : <>Guest price: <Money minor={call.quotedUnitPriceMinor * call.quantity} currency={restaurant?.currencyCode} /> total</>}</p>
              : <label className="block space-y-1.5 text-xs font-medium"><span>Unit price ({restaurant?.currencyCode ?? 'PKR'}) · 0 for complimentary</span><Input aria-label={`Unit price for request ${call.id}`} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /><span className="block text-muted-foreground">Total: {unitPriceMinor !== null ? <Money minor={unitPriceMinor * call.quantity} currency={restaurant?.currencyCode} /> : 'Enter a valid price'}</span></label>)}
            <div className="flex gap-2">
              {!call.claimedAt && <LoadingButton variant="outline" loading={claim.isPending} disabled={resolve.isPending} onClick={() => claim.mutate(call.id)}>Claim</LoadingButton>}
              <LoadingButton loading={resolve.isPending} disabled={claim.isPending || (service && !valid)} onClick={() => resolve.mutate({ callId: call.id, unitPriceMinor: service ? unitPriceMinor ?? 0 : 0 })}>{service ? 'Mark delivered' : 'Resolve'}</LoadingButton>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
