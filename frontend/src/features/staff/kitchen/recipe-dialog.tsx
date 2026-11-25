'use client';

import { useQuery } from '@tanstack/react-query';
import { BookOpen } from 'lucide-react';
import { kitchenApi } from '@/api';
import { CodeChips } from '@/components/shared/allergen-chips';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { formatDuration } from '@/lib/format';
import { useState } from 'react';

/** The cook's view of a dish: ingredient amounts scaled to the ordered quantity, the steps, and the allergen checklist. */
export function RecipeDialog({ dishId, quantity, name }: { dishId: string; quantity: number; name: string }) {
  const [open, setOpen] = useState(false);
  const recipe = useQuery({ queryKey: ['recipe', dishId, quantity], queryFn: () => kitchenApi.recipe(dishId, quantity), enabled: open });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="xs" />}>
        <BookOpen /> Recipe
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{name} × {quantity}</DialogTitle>
          <DialogDescription>Quantities are already scaled for this order.</DialogDescription>
        </DialogHeader>
        <QueryBoundary query={recipe} rows={2}>
          {(data) => (
            <div className="space-y-4 text-sm">
              <CodeChips codes={data.allergenChecklist} danger={data.allergenChecklist} emptyLabel="No allergens" />
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
                {data.ingredients.map((ing) => (
                  <li key={ing.ingredientId} className="flex justify-between border-b py-1">
                    <span>{ing.name}</span>
                    <span className="tabular-nums text-muted-foreground">{ing.quantity} {ing.unit}</span>
                  </li>
                ))}
              </ul>
              {data.steps.length > 0 && (
                <ol className="space-y-2">
                  {data.steps.map((step) => (
                    <li key={step.stepNo} className="flex gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{step.stepNo}</span>
                      <span>{step.instruction}{step.durationSeconds ? <span className="text-muted-foreground"> ({formatDuration(step.durationSeconds)})</span> : null}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}
