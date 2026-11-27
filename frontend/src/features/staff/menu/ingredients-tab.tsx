'use client';

import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { AddTile } from '@/components/shared/add-tile';
import { CodeChips } from '@/components/shared/allergen-chips';
import { RemoveButton } from '@/components/shared/remove-button';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { IngredientDialog } from '@/features/staff/menu/ingredient-dialog';
import { localName, type MenuLanguage } from '@/features/staff/menu/menu-names';
import { useIngredientActions, type MenuData } from '@/hooks/use-menu-admin';
import { humanize } from '@/lib/format';
import type { Ingredient } from '@/api';

/** The pantry: every ingredient with the allergens and diets that guests are warned about. */
export function IngredientsTab({ data, restaurantId, languages }: { data: MenuData; restaurantId: string; languages: MenuLanguage[] }) {
  const actions = useIngredientActions(restaurantId);
  const [editing, setEditing] = useState<Ingredient | 'new' | null>(null);
  const sorted = data.ingredients
    .map((ingredient) => ({ ingredient, name: localName(ingredient.translations, languages[0].code) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {sorted.map(({ ingredient, name }) => {
        const uses = data.dishes.filter((d) => !d.archived && d.ingredients.some((i) => i.ingredientId === ingredient.id)).length;
        return (
          <Card key={ingredient.id} role="group" aria-label={name}>
            <CardContent className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{name}</p>
                  <p className="text-xs text-muted-foreground">{uses ? `In ${uses} dish${uses === 1 ? '' : 'es'}` : 'Not used yet'}</p>
                </div>
                <div className="flex">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ingredient ${name}`} onClick={() => setEditing(ingredient)}><Pencil /></Button>
                  <RemoveButton
                    label={`Remove ingredient ${name}`}
                    description="It can no longer be added to dishes."
                    confirmLabel="Remove ingredient"
                    blockedReason={uses ? 'Dishes still use it' : undefined}
                    onConfirm={() => actions.remove.mutate(ingredient.id)}
                  />
                </div>
              </div>
              <CodeChips codes={ingredient.allergens.map((a) => a.allergenCode)} danger={ingredient.allergens.map((a) => a.allergenCode)} emptyLabel="No common allergens" />
              {ingredient.dietConflicts.length > 0 && (
                <p className="text-xs text-muted-foreground">Not {ingredient.dietConflicts.map((d) => humanize(d.dietCode).toLowerCase()).join(', ')}</p>
              )}
            </CardContent>
          </Card>
        );
      })}
      <AddTile label="Add ingredient" className="min-h-28" onClick={() => setEditing('new')} />
      {editing && (
        <IngredientDialog restaurantId={restaurantId} ingredient={editing === 'new' ? null : editing} languages={languages} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}
