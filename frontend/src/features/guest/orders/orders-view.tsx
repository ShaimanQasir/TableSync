'use client';

import { ScrollText } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ItemStateBadge, OrderStateBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PendingOrders } from '@/features/guest/orders/pending-orders';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCancelOrder, useGuestOrders } from '@/hooks/use-guest-data';
import { formatTime } from '@/lib/format';
import { useCartStore } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';
import type { Order } from '@/api';

/** Cancelling is only possible before the kitchen starts, which the server also enforces. */
const canCancel = (order: Order): boolean => (order.state === 'PENDING_APPROVAL' || order.state === 'APPROVED') && order.items.every((i) => i.state === 'QUEUED');

export function OrdersView() {
  const [scope, setScope] = useState<'mine' | 'table'>('mine');
  const orders = useGuestOrders(scope);
  const myGuestId = useGuestStore((s) => s.join?.guest.id);
  const cancel = useCancelOrder();
  const hasPending = useCartStore((s) => s.outbox.length > 0);

  return (
    <>
      <PageHeader title="Your orders" description="Watch each dish move from the kitchen to your table." />
      <Tabs value={scope} onValueChange={(value) => setScope(value as 'mine' | 'table')}>
        <TabsList>
          <TabsTrigger value="mine">Mine</TabsTrigger>
          <TabsTrigger value="table">Whole table</TabsTrigger>
        </TabsList>
      </Tabs>
      <PendingOrders />
      <QueryBoundary query={orders}>
        {({ items }) =>
          items.length === 0 ? (
            hasPending ? null : 
            <EmptyState icon={ScrollText} title="No orders yet" description="Pick something from the menu and send it to the kitchen." />
          ) : (
            <div className="space-y-3">
              {items.map((order, index) => (
                <FadeIn key={order.id} index={index}>
                  <Card>
                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="text-sm text-muted-foreground">Sent at {formatTime(order.submittedAt)}</p>
                        <OrderStateBadge state={order.state} />
                      </div>
                      {order.rejectionReason && <p className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">Declined: {order.rejectionReason}</p>}
                      <ul className="divide-y rounded-xl border">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                            <span>{item.quantity} × {item.dishName}{item.omissions.length > 0 && <span className="block text-xs text-muted-foreground">No {item.omissions.map((o) => o.name).join(', ')}</span>}</span>
                            <ItemStateBadge state={item.state} />
                          </li>
                        ))}
                      </ul>
                      <div className="flex items-center justify-between">
                        <Money minor={order.totalMinor} className="font-semibold" />
                        {order.guestId === myGuestId && canCancel(order) && (
                          <ConfirmDialog
                            trigger={<Button variant="outline" size="sm">Cancel order</Button>}
                            title="Cancel this order?"
                            description="The kitchen has not started yet, so nothing is charged."
                            confirmLabel="Cancel order"
                            destructive
                            pending={cancel.isPending}
                            onConfirm={() => cancel.mutate(order.id)}
                          />
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </FadeIn>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}
