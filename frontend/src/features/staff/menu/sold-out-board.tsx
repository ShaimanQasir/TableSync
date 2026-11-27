'use client';

import { UtensilsCrossed } from 'lucide-react';
import { DishPhoto } from '@/components/shared/dish-photo';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { Money } from '@/components/shared/money';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Card, CardContent } from '@/components/ui/card';
import { AvailabilitySwitch } from '@/features/staff/menu/availability-switch';
import { useBranchMenu, useStockouts } from '@/hooks/use-staff-data';

/** The "86 board" for waiters and cooks: the menu as guests see it, with a switch for what has run out. */
export function SoldOutBoard({ slug, branchId }: { slug: string; branchId: string }) {
  const menu = useBranchMenu(slug, branchId);
  const stockouts = useStockouts(branchId);
  const soldOut = new Set((stockouts.data ?? []).map((s) => s.dishId));

  return (
    <>
      <PageHeader title="Menu" description="Switch a dish off when the kitchen runs out. It disappears from guests' ordering at this branch straight away." />
      <QueryBoundary query={menu}>
        {({ categories, restaurant }) =>
          categories.every((c) => c.dishes.length === 0) ? (
            <EmptyState icon={UtensilsCrossed} title="No dishes yet" description="A manager can add them from this page." />
          ) : (
            categories.map((category, index) => (
              <FadeIn key={category.id} index={index}>
                <section aria-label={category.name} className="space-y-3">
                  <h2 className="text-lg font-semibold">{category.name}</h2>
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {category.dishes.map((dish) => (
                      <Card key={dish.id}>
                        <CardContent className="flex items-center gap-3">
                          <DishPhoto src={dish.imagePath} name={dish.name} className="size-14 shrink-0 rounded-xl" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{dish.name}</p>
                            <p className="text-sm text-muted-foreground"><Money minor={dish.priceMinor} currency={restaurant.currencyCode} /></p>
                          </div>
                          <AvailabilitySwitch branchId={branchId} dishId={dish.id} name={dish.name} soldOut={soldOut.has(dish.id)} />
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </section>
              </FadeIn>
            ))
          )
        }
      </QueryBoundary>
    </>
  );
}
