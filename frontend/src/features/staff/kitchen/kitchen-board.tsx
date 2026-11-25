'use client';

import { AlertTriangle, ChefHat, Clock, Flame, UtensilsCrossed } from 'lucide-react';
import { ordersApi } from '@/api';
import { CodeChips } from '@/components/shared/allergen-chips';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { RecipeDialog } from '@/features/staff/kitchen/recipe-dialog';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useKitchenActions, useKitchenBoard } from '@/hooks/use-staff-data';
import { formatDuration } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { KdsTicket } from '@/api';

type Lane = 'queued' | 'cooking' | 'ready';

const LANES: { key: Lane; title: string; icon: typeof Clock }[] = [
  { key: 'queued', title: 'Queued', icon: Clock },
  { key: 'cooking', title: 'Cooking', icon: Flame },
  { key: 'ready', title: 'Ready to serve', icon: UtensilsCrossed },
];

export function KitchenBoard() {
  const { branchId } = useStaffContext();
  const board = useKitchenBoard(branchId);

  return (
    <>
      <PageHeader title="Kitchen" description="Tickets arrive the moment an order is approved. Start a ticket when you begin cooking, and mark it ready when it leaves the pass." />
      <QueryBoundary query={board} rows={3}>
        {(data) =>
          data.queued.length + data.cooking.length + data.ready.length === 0 ? (
            <EmptyState icon={ChefHat} title="The kitchen is clear" description="New tickets show up here instantly." />
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {LANES.map(({ key, title, icon: Icon }) => (
                <section key={key} className="space-y-3 rounded-2xl bg-muted/50 p-3" aria-label={title}>
                  <h2 className="flex items-center gap-2 px-1 text-sm font-medium"><Icon className="size-4 text-primary" /> {title} <span className="text-muted-foreground">({data[key].length})</span></h2>
                  {branchId && data[key].map((ticket, index) => (
                    <FadeIn key={ticket.id} index={index}>
                      <TicketCard ticket={ticket} lane={key} branchId={branchId} />
                    </FadeIn>
                  ))}
                </section>
              ))}
            </div>
          )
        }
      </QueryBoundary>
    </>
  );
}

function TicketCard({ ticket, lane, branchId }: { ticket: KdsTicket; lane: Lane; branchId: string }) {
  const { start, ready } = useKitchenActions(branchId);
  const served = useAction(ordersApi.served, [keys.kds(branchId), keys.floor(branchId)]);

  return (
    <Card className={cn(ticket.allergyAlert && 'border-destructive/50', ticket.overdue && 'border-amber-500/60')}>
      <CardContent className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{ticket.quantity} × {ticket.dishName}</p>
            <p className="text-xs text-muted-foreground">Table {ticket.tableLabel} · {ticket.guestName}</p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="text-sm font-medium tabular-nums">{formatDuration(ticket.waitingSeconds)}</span>
            {ticket.overdue && <ToneBadge tone="warning">Overdue</ToneBadge>}
          </div>
        </div>
        {ticket.allergyAlert && (
          <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2 text-xs font-medium text-destructive" role="alert">
            <AlertTriangle className="size-4 shrink-0" /> Allergy alert: {[...ticket.conflicts.allergens, ...ticket.conflicts.diets].join(', ') || 'check with the guest'}
          </div>
        )}
        {ticket.omitted.length > 0 && <p className="text-sm font-medium text-primary">No {ticket.omitted.join(', ')}</p>}
        {(ticket.note || ticket.orderNote) && <p className="text-sm text-muted-foreground">“{ticket.note ?? ticket.orderNote}”</p>}
        <CodeChips codes={ticket.guestAllergens} danger={ticket.guestAllergens} />
        <div className="flex items-center justify-between gap-2">
          <RecipeDialog dishId={ticket.dishId} quantity={ticket.quantity} name={ticket.dishName} />
          {lane === 'queued' && <LoadingButton loading={start.isPending} onClick={() => start.mutate(ticket.id)}>Start cooking</LoadingButton>}
          {lane === 'cooking' && <LoadingButton loading={ready.isPending} onClick={() => ready.mutate(ticket.id)}>Mark ready</LoadingButton>}
          {lane === 'ready' && <LoadingButton variant="outline" loading={served.isPending} onClick={() => served.mutate(ticket.id)}>Served</LoadingButton>}
        </div>
      </CardContent>
    </Card>
  );
}
