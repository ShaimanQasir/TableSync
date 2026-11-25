'use client';

import { UtensilsCrossed } from 'lucide-react';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useDishes, useStockoutActions, useStockouts } from '@/hooks/use-staff-data';

/** The "86 board": flip a dish to sold out for this branch and guests stop seeing it as orderable immediately. */
export function MenuBoard() {
  const { restaurantId, branchId, restaurant } = useStaffContext();
  const dishes = useDishes(restaurantId);
  const stockouts = useStockouts(branchId);

  return (
    <>
      <PageHeader title="Menu" description="Switch a dish off when the kitchen runs out. It disappears from guests' ordering at this branch straight away." />
      <QueryBoundary query={dishes}>
        {(items) => {
          const soldOut = new Set((stockouts.data ?? []).map((s) => s.dishId));
          const active = items.filter((d) => !d.archived);
          if (active.length === 0) return <EmptyState icon={UtensilsCrossed} title="No dishes yet" />;
          return (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {active.map((dish, index) => (
                <FadeIn key={dish.id} index={index}>
                  {branchId && <DishRow branchId={branchId} dishId={dish.id} name={dish.translations[0]?.name ?? 'Dish'} priceMinor={dish.priceMinor} currency={restaurant?.currencyCode} soldOut={soldOut.has(dish.id)} />}
                </FadeIn>
              ))}
            </div>
          );
        }}
      </QueryBoundary>
    </>
  );
}

function DishRow({ branchId, dishId, name, priceMinor, currency, soldOut }: { branchId: string; dishId: string; name: string; priceMinor: number; currency?: string; soldOut: boolean }) {
  const { markSoldOut, restock } = useStockoutActions(branchId);
  const busy = markSoldOut.isPending || restock.isPending;
  return (
    <Card>
      <CardContent className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-medium">{name}</p>
          <p className="text-sm text-muted-foreground"><Money minor={priceMinor} currency={currency} /></p>
        </div>
        <div className="flex items-center gap-3">
          {soldOut && <ToneBadge tone="danger">Sold out</ToneBadge>}
          <Switch checked={!soldOut} disabled={busy} aria-label={`${name} available`} onCheckedChange={(available) => (available ? restock.mutate(dishId) : markSoldOut.mutate(dishId))} />
        </div>
      </CardContent>
    </Card>
  );
}
