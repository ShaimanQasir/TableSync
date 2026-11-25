'use client';

import { BellRing } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useCallActions, useCallInbox } from '@/hooks/use-staff-data';
import { formatTime, humanize } from '@/lib/format';
import type { StaffCall } from '@/api';

export function CallsBoard() {
  const { branchId } = useStaffContext();
  const [state, setState] = useState<'open' | 'all'>('open');
  const inbox = useCallInbox(branchId, state);

  return (
    <>
      <PageHeader
        title="Calls"
        description="Guests asking for water, cutlery, the bill or a hand. Claim a call so colleagues know you are on it."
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
            <EmptyState icon={BellRing} title="No calls" description="Calls show up here the moment a guest taps the button." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {items.map((call, index) => (
                <FadeIn key={call.id} index={index}>{branchId && <CallCard call={call} branchId={branchId} />}</FadeIn>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}

function CallCard({ call, branchId }: { call: StaffCall; branchId: string }) {
  const { claim, resolve } = useCallActions(branchId);
  const resolved = call.resolvedAt !== null;
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">Table {call.tableLabel}</p>
            <p className="text-xs text-muted-foreground">{call.guest.displayName} · seat {call.guest.seatNo} · {formatTime(call.createdAt)}</p>
          </div>
          <ToneBadge tone={resolved ? 'success' : call.claimedAt ? 'info' : 'warning'}>{resolved ? 'Resolved' : call.claimedAt ? 'Claimed' : 'Waiting'}</ToneBadge>
        </div>
        <p className="text-sm">{humanize(call.kind)}{call.note ? ` · “${call.note}”` : ''}</p>
        {call.claimedBy && <p className="text-xs text-muted-foreground">Taken by {call.claimedBy.fullName}</p>}
        {!resolved && (
          <div className="flex gap-2">
            {!call.claimedAt && <LoadingButton variant="outline" loading={claim.isPending} onClick={() => claim.mutate(call.id)}>Claim</LoadingButton>}
            <LoadingButton loading={resolve.isPending} onClick={() => resolve.mutate(call.id)}>Resolve</LoadingButton>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
