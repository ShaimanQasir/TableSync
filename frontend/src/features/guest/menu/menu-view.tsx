'use client';

import { Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CodeChips } from '@/components/shared/allergen-chips';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Input } from '@/components/ui/input';
import { assessDish } from '@/features/guest/dish-safety';
import { DishCard } from '@/features/guest/menu/dish-card';
import { DishSheet } from '@/features/guest/menu/dish-sheet';
import { MoodPicks } from '@/features/guest/menu/mood-picks';
import { WelcomeBanner } from '@/features/guest/menu/welcome-banner';
import { useGuestSession, useMenu } from '@/hooks/use-guest-data';
import { useGuestStore } from '@/stores/guest-store';
import type { MenuDish } from '@/api';

const strictest = (...lists: (string[] | undefined)[]): string[] => [...new Set(lists.flatMap((list) => list ?? []))];

export function MenuView() {
  const menu = useMenu();
  const session = useGuestSession();
  const [openDishId, setOpenDishId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const profile = useGuestStore((s) => s.profile);
  // Both the visit (server) and this phone know the guest's allergies; either copy can be the older one (a save made just before
  // going offline, a saved copy restored without a connection). Warning about both means a warning is never lost.
  const allergens = useMemo(() => strictest(session.data?.guest.allergens, profile.allergens), [session.data, profile.allergens]);
  const diets = useMemo(() => strictest(session.data?.guest.diets, profile.diets), [session.data, profile.diets]);
  const dishes = useMemo(() => new Map<string, MenuDish>((menu.data?.categories ?? []).flatMap((c) => c.dishes).map((d) => [d.id, d])), [menu.data]);
  const openDish = openDishId ? (dishes.get(openDishId) ?? null) : null;
  const query = search.trim().toLowerCase();

  return (
    <>
      <WelcomeBanner />
      {allergens.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-destructive/10 p-3 text-sm">
          <ShieldAlert className="size-4 text-destructive" /> <span className="font-medium text-destructive">Avoiding:</span>
          <CodeChips codes={allergens} danger={allergens} />
        </div>
      )}
      <MoodPicks onPick={setOpenDishId} />
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="h-10 pl-9" placeholder="Search the menu" aria-label="Search the menu" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <QueryBoundary query={menu} rows={4}>
        {(data) => {
          const categories = data.categories
            .map((c) => ({ ...c, dishes: c.dishes.filter((d) => !query || d.name.toLowerCase().includes(query)) }))
            .filter((c) => c.dishes.length > 0);
          if (categories.length === 0) return <EmptyState icon={Search} title="Nothing found" description="Try a different word." />;
          return (
            <div className="space-y-7">
              {categories.map((category, index) => (
                <FadeIn key={category.id} index={index} className="space-y-3">
                  <h2 className="text-lg font-semibold tracking-tight">{category.name}</h2>
                  <div className="space-y-3">
                    {category.dishes.map((dish) => (
                      <DishCard key={dish.id} dish={dish} safety={assessDish(dish, allergens, diets)} onOpen={() => setOpenDishId(dish.id)} />
                    ))}
                  </div>
                </FadeIn>
              ))}
            </div>
          );
        }}
      </QueryBoundary>
      <DishSheet dish={openDish} safety={openDish ? assessDish(openDish, allergens, diets) : null} guestAllergens={allergens} onClose={() => setOpenDishId(null)} />
    </>
  );
}
