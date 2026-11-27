'use client';

import { ChefHat, Carrot, UtensilsCrossed } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isManager } from '@/config/routes';
import { DishesTab } from '@/features/staff/menu/dishes-tab';
import { IngredientsTab } from '@/features/staff/menu/ingredients-tab';
import { SoldOutBoard } from '@/features/staff/menu/sold-out-board';
import { StationsTab } from '@/features/staff/menu/stations-tab';
import { useMenuData, useMenuLanguages } from '@/hooks/use-menu-admin';
import { useStaffContext } from '@/hooks/use-staff-context';
import type { RestaurantDetail } from '@/api';

/** Managers edit the menu; waiters and cooks mark what has run out. */
export function MenuScreen() {
  const { role, restaurant, branchId } = useStaffContext();
  if (!restaurant || !branchId) return <Skeleton className="h-40 w-full rounded-2xl" />;
  if (!isManager(role)) return <SoldOutBoard slug={restaurant.slug} branchId={branchId} />;
  return <MenuManager key={restaurant.id} restaurant={restaurant} branchId={branchId} />;
}

function MenuManager({ restaurant, branchId }: { restaurant: RestaurantDetail; branchId: string }) {
  const menu = useMenuData(restaurant.id);
  const languages = useMenuLanguages(restaurant);
  const shared = { restaurantId: restaurant.id, languages };

  return (
    <>
      <PageHeader title="Menu" description="Arrange categories, add dishes and change prices. Guests see every change straight away." />
      <QueryBoundary query={menu} rows={4}>
        {(data) => (
          <Tabs defaultValue="dishes" className="gap-6">
            <TabsList>
              <TabsTrigger value="dishes"><UtensilsCrossed /> Dishes</TabsTrigger>
              <TabsTrigger value="ingredients"><Carrot /> Ingredients</TabsTrigger>
              <TabsTrigger value="stations"><ChefHat /> Kitchen stations</TabsTrigger>
            </TabsList>
            <TabsContent value="dishes"><DishesTab {...shared} data={data} branchId={branchId} currency={restaurant.currencyCode} /></TabsContent>
            <TabsContent value="ingredients"><IngredientsTab {...shared} data={data} /></TabsContent>
            <TabsContent value="stations"><StationsTab restaurantId={restaurant.id} data={data} /></TabsContent>
          </Tabs>
        )}
      </QueryBoundary>
    </>
  );
}
