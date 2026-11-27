'use client';

import { Clock, Pencil } from 'lucide-react';
import { CodeChips } from '@/components/shared/allergen-chips';
import { DishPhoto } from '@/components/shared/dish-photo';
import { MoveButtons } from '@/components/shared/move-buttons';
import { RemoveButton } from '@/components/shared/remove-button';
import { SpiceLevel } from '@/components/shared/spice-level';
import { Button } from '@/components/ui/button';
import { AvailabilitySwitch } from '@/features/staff/menu/availability-switch';
import { PriceEditor } from '@/features/staff/menu/price-editor';
import type { useDishActions } from '@/hooks/use-menu-admin';
import { cn } from '@/lib/utils';
import type { AdminDish } from '@/api';

interface DishTileProps {
  dish: AdminDish;
  name: string;
  description: string | null;
  stationName: string;
  currency?: string;
  branchId: string;
  soldOut: boolean;
  isFirst: boolean;
  isLast: boolean;
  actions: ReturnType<typeof useDishActions>;
  onEdit: () => void;
  onMove: (step: -1 | 1) => void;
}

/** One dish as a manager sees it: photo, price (editable in place), availability, order and removal. */
export function DishTile({ dish, name, description, stationName, currency, branchId, soldOut, isFirst, isLast, actions, onEdit, onMove }: DishTileProps) {
  return (
    <article aria-label={name} className="flex h-full flex-col overflow-hidden rounded-3xl border bg-card transition-shadow hover:shadow-lg hover:shadow-primary/10">
      <button type="button" aria-label={`Open ${name}`} onClick={onEdit} className="group block overflow-hidden focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset">
        <DishPhoto src={dish.imagePath} name={name} className={cn('aspect-[16/10] w-full transition-transform duration-300 group-hover:scale-105', soldOut && 'grayscale')} />
      </button>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap items-start justify-between gap-x-2">
          <h3 className="min-w-0 py-0.5 text-base font-semibold">{name}</h3>
          <PriceEditor
            name={name}
            priceMinor={dish.priceMinor}
            currency={currency}
            pending={actions.setPrice.isPending}
            onSave={(priceMinor, done) => actions.setPrice.mutate({ dishId: dish.id, priceMinor, version: dish.version }, { onSuccess: done })}
          />
        </div>
        {description && <p className="line-clamp-2 text-sm text-muted-foreground">{description}</p>}
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{stationName}</span>
          <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {dish.prepMinutes} min</span>
          <SpiceLevel level={dish.spiceLevel} />
        </div>
        <CodeChips codes={dish.allergens.map((a) => a.code)} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          <AvailabilitySwitch branchId={branchId} dishId={dish.id} name={name} soldOut={soldOut} />
          <div className="ml-auto flex">
            <MoveButtons name={name} direction="horizontal" isFirst={isFirst} isLast={isLast} disabled={actions.order.isPending} onMove={onMove} />
            <Button variant="ghost" size="icon-sm" aria-label={`Edit ${name}`} onClick={onEdit}><Pencil /></Button>
            <RemoveButton
              label={`Remove ${name}`}
              description="It leaves the menu at every branch. Past orders and reports are kept."
              confirmLabel="Remove dish"
              onConfirm={() => actions.remove.mutate(dish.id)}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
