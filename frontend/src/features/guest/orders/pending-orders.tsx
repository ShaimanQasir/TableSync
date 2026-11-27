'use client';

import { CloudOff, Loader2, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Money } from '@/components/shared/money';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ROUTES } from '@/config/routes';
import { useOnline } from '@/hooks/use-online';
import { formatTime } from '@/lib/format';
import { orderTotal, useCartStore, type PendingOrder } from '@/stores/cart-store';

/** Orders still on this phone: waiting for a connection or being delivered. They move to the list below once the restaurant has them. */
export function PendingOrders() {
  const outbox = useCartStore((s) => s.outbox);
  const online = useOnline();
  if (outbox.length === 0) return null;
  return (
    <section aria-label="Orders not sent yet" className="space-y-3">
      {outbox.map((order) => <PendingCard key={order.clientUuid} order={order} online={online} />)}
    </section>
  );
}

function PendingCard({ order, online }: { order: PendingOrder; online: boolean }) {
  const router = useRouter();
  return (
    <Card className="border-dashed border-primary/40 bg-primary/5">
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">Ordered at {formatTime(order.queuedAt)}</p>
          {online ? (
            <ToneBadge tone="info"><Loader2 className="size-3 animate-spin" /> Sending</ToneBadge>
          ) : (
            <ToneBadge tone="warning"><CloudOff className="size-3" /> Waiting for connection</ToneBadge>
          )}
        </div>
        <ul className="divide-y rounded-xl border bg-background">
          {order.lines.map((line) => (
            <li key={line.key} className="px-3 py-2 text-sm">
              {line.quantity} × {line.name}
              {line.omissions.length > 0 && <span className="block text-xs text-muted-foreground">No {line.omissions.map((o) => o.name).join(', ')}</span>}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Money minor={orderTotal(order)} className="font-semibold" />
          {order.attempted ? (
            <p className="text-xs text-muted-foreground">Making sure it arrived. It will never be ordered twice.</p>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                useCartStore.getState().withdraw(order.clientUuid);
                router.push(ROUTES.guest.menu);
              }}
            >
              <Pencil /> Change order
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
