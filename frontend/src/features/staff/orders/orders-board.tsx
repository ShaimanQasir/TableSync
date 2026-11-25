'use client';

import { AlertTriangle, ClipboardList } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ItemStateBadge, OrderStateBadge } from '@/components/shared/status-badge';
import { CodeChips } from '@/components/shared/allergen-chips';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useOrderActions, useOrderInbox } from '@/hooks/use-staff-data';
import { formatTime } from '@/lib/format';
import type { StaffOrder } from '@/api';

export function OrdersBoard() {
  const { branchId } = useStaffContext();
  const [state, setState] = useState<'pending' | 'all'>('pending');
  const inbox = useOrderInbox(branchId, state);

  return (
    <>
      <PageHeader
        title="Orders"
        description="New orders wait here until a waiter approves them. Approved orders go straight to the kitchen."
        actions={
          <Tabs value={state} onValueChange={(value) => setState(value as 'pending' | 'all')}>
            <TabsList>
              <TabsTrigger value="pending">Needs approval</TabsTrigger>
              <TabsTrigger value="all">All orders</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />
      <QueryBoundary query={inbox}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState icon={ClipboardList} title={state === 'pending' ? 'Nothing waiting' : 'No orders yet'} description="New orders appear here the moment a guest sends them." />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((order, index) => (
                <FadeIn key={order.id} index={index}>
                  {branchId && <OrderCard order={order} branchId={branchId} />}
                </FadeIn>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}

function OrderCard({ order, branchId }: { order: StaffOrder; branchId: string }) {
  const { approve, reject, served } = useOrderActions(branchId);
  return (
    <Card className={order.allergenWarnings.length > 0 ? 'border-destructive/40' : undefined}>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Table {order.tableLabel} · {order.guest.displayName}</CardTitle>
          <p className="text-xs text-muted-foreground">Seat {order.guest.seatNo} · {formatTime(order.submittedAt)}</p>
        </div>
        <OrderStateBadge state={order.state} />
      </CardHeader>
      <CardContent className="space-y-3">
        {order.allergenWarnings.length > 0 && (
          <div className="flex gap-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <div>
              <p className="font-medium">Allergy warning</p>
              {order.allergenWarnings.map((w) => (
                <p key={w.dishName}>{w.dishName}: {w.allergens.join(', ')}</p>
              ))}
            </div>
          </div>
        )}
        <CodeChips codes={order.guest.allergens} danger={order.guest.allergens} />
        <ul className="divide-y rounded-xl border">
          {order.items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{item.quantity} × {item.dishName}</p>
                {item.omissions.length > 0 && <p className="text-xs text-muted-foreground">No {item.omissions.map((o) => o.name).join(', ')}</p>}
                {item.note && <p className="text-xs text-muted-foreground">“{item.note}”</p>}
              </div>
              <div className="flex items-center gap-2">
                <ItemStateBadge state={item.state} />
                {item.state === 'READY' && (
                  <Button size="xs" disabled={served.isPending} onClick={() => served.mutate(item.id)}>Served</Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {order.note && <p className="text-sm text-muted-foreground">Order note: {order.note}</p>}
        <div className="flex items-center justify-between">
          <Money minor={order.totalMinor} className="font-semibold" />
          {order.state === 'PENDING_APPROVAL' && (
            <div className="flex gap-2">
              <ConfirmDialog
                trigger={<Button variant="outline" disabled={approve.isPending}>Reject</Button>}
                title="Reject this order?"
                description="The guest is told why, and nothing is sent to the kitchen."
                reasonLabel="Reason (for example, out of stock)"
                confirmLabel="Reject order"
                destructive
                pending={reject.isPending}
                onConfirm={(reason) => reject.mutate({ orderId: order.id, reason })}
              />
              <LoadingButton loading={approve.isPending} disabled={reject.isPending} onClick={() => approve.mutate(order.id)}>Approve</LoadingButton>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
