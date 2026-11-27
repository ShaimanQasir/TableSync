'use client';

import { Pencil, Plus, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { AddTile } from '@/components/shared/add-tile';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { MoveButtons } from '@/components/shared/move-buttons';
import { NameDialog } from '@/components/shared/name-dialog';
import { RemoveButton } from '@/components/shared/remove-button';
import { Button } from '@/components/ui/button';
import { DishEditor } from '@/features/staff/menu/dish-editor';
import { DishTile } from '@/features/staff/menu/dish-tile';
import { localName, mergeNames, moveId, nextSortOrder, type MenuLanguage } from '@/features/staff/menu/menu-names';
import { useCategoryActions, useDishActions, type MenuData } from '@/hooks/use-menu-admin';
import { useStockouts } from '@/hooks/use-staff-data';
import type { Category } from '@/api';

type Editor =
  | { kind: 'new-category' }
  | { kind: 'rename-category'; category: Category }
  | { kind: 'dish'; dishId: string | null; categoryId: string };

interface DishesTabProps {
  data: MenuData;
  restaurantId: string;
  branchId: string;
  currency?: string;
  languages: MenuLanguage[];
}

/** The menu as it reads to guests: categories in order, each with its dishes. */
export function DishesTab({ data, restaurantId, branchId, currency, languages }: DishesTabProps) {
  const categoryActions = useCategoryActions(restaurantId);
  const dishActions = useDishActions(restaurantId);
  const stockouts = useStockouts(branchId);
  const [editor, setEditor] = useState<Editor | null>(null);
  const close = () => setEditor(null);

  const [main, second] = languages;
  const soldOut = new Set((stockouts.data ?? []).map((s) => s.dishId));
  const categoryIds = data.categories.map((c) => c.id);
  const renaming = editor?.kind === 'rename-category' ? editor.category : null;
  const nameIn = (category: Category, locale: string) => category.translations.find((t) => t.localeCode === locale)?.name;

  const saveCategory = (name: string, extra: string) => {
    const saved = renaming?.translations.map((t) => ({ locale: t.localeCode, name: t.name })) ?? [];
    const translations = mergeNames(saved, { [main.code]: name, ...(second ? { [second.code]: extra } : {}) });
    if (renaming) categoryActions.update.mutate({ categoryId: renaming.id, body: { translations } }, { onSuccess: close });
    else categoryActions.create.mutate({ translations, sortOrder: nextSortOrder(data.categories) }, { onSuccess: close });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Categories" className="flex flex-wrap gap-2">
          {data.categories.map((category) => (
            <a key={category.id} href={`#category-${category.id}`} className="rounded-full border px-3 py-1 text-sm transition-colors hover:border-primary hover:text-primary">
              {localName(category.translations, main.code)}
            </a>
          ))}
        </nav>
        <Button className="ml-auto" onClick={() => setEditor({ kind: 'new-category' })}><Plus /> Add category</Button>
      </div>

      {data.categories.length === 0 && (
        <EmptyState icon={UtensilsCrossed} title="Your menu is empty" description="Start with a category such as Starters or Drinks, then add dishes to it." />
      )}

      {data.categories.map((category, index) => {
        const name = localName(category.translations, main.code);
        const translated = second && nameIn(category, second.code);
        const dishes = data.dishes.filter((d) => d.categoryId === category.id && !d.archived);
        const dishIds = dishes.map((d) => d.id);
        return (
          <FadeIn key={category.id} index={index}>
            <section id={`category-${category.id}`} aria-label={name} className="scroll-mt-20 space-y-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-xl font-semibold tracking-tight">{name}</h2>
                {translated && <span dir={second.rtl ? 'rtl' : undefined} className="text-muted-foreground">{translated}</span>}
                <span className="text-sm text-muted-foreground">{dishes.length} dish{dishes.length === 1 ? '' : 'es'}</span>
                <div className="ml-auto flex">
                  <MoveButtons
                    name={`category ${name}`}
                    direction="vertical"
                    isFirst={index === 0}
                    isLast={index === data.categories.length - 1}
                    disabled={categoryActions.order.isPending}
                    onMove={(step) => categoryActions.order.mutate(moveId(categoryIds, category.id, step))}
                  />
                  <Button variant="ghost" size="icon-sm" aria-label={`Rename category ${name}`} onClick={() => setEditor({ kind: 'rename-category', category })}><Pencil /></Button>
                  <RemoveButton
                    label={`Remove category ${name}`}
                    description="It disappears from the menu."
                    confirmLabel="Remove category"
                    blockedReason={dishes.length ? 'Move or remove its dishes first' : undefined}
                    onConfirm={() => categoryActions.remove.mutate(category.id)}
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {dishes.map((dish, position) => (
                  <DishTile
                    key={dish.id}
                    dish={dish}
                    name={localName(dish.translations, main.code)}
                    description={dish.translations.find((t) => t.locale === main.code)?.description ?? null}
                    stationName={data.stations.find((s) => s.id === dish.stationId)?.name ?? ''}
                    currency={currency}
                    branchId={branchId}
                    soldOut={soldOut.has(dish.id)}
                    isFirst={position === 0}
                    isLast={position === dishes.length - 1}
                    actions={dishActions}
                    onEdit={() => setEditor({ kind: 'dish', dishId: dish.id, categoryId: category.id })}
                    onMove={(step) => dishActions.order.mutate({ categoryId: category.id, ids: moveId(dishIds, dish.id, step) })}
                  />
                ))}
                <AddTile label="Add dish" aria-label={`Add a dish to ${name}`} className="min-h-56" onClick={() => setEditor({ kind: 'dish', dishId: null, categoryId: category.id })} />
              </div>
            </section>
          </FadeIn>
        );
      })}

      {(editor?.kind === 'new-category' || renaming) && (
        <NameDialog
          title={renaming ? 'Rename category' : 'Add a category'}
          description="Categories are the headings guests scroll through."
          label={`Category name (${main.label})`}
          placeholder="Desserts"
          submitLabel={renaming ? 'Save' : 'Create category'}
          initialName={renaming ? nameIn(renaming, main.code) : ''}
          extra={second && { label: `Name in ${second.label} (optional)`, initial: renaming ? nameIn(renaming, second.code) : '', dir: second.rtl ? 'rtl' : undefined }}
          pending={categoryActions.create.isPending || categoryActions.update.isPending}
          onClose={close}
          onSubmit={saveCategory}
        />
      )}
      {editor?.kind === 'dish' && (
        <DishEditor restaurantId={restaurantId} data={data} languages={languages} dishId={editor.dishId} categoryId={editor.categoryId} onClose={close} />
      )}
    </div>
  );
}
