import { Flame, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Money } from '@/components/shared/money';
import { Badge } from '@/components/ui/badge';
import type { DishSafety } from '@/features/guest/dish-safety';
import { humanize } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { MenuDish } from '@/api';

export function SpiceLevel({ level }: { level: number }) {
  if (level === 0) return null;
  return (
    <span className="inline-flex" aria-label={`Spice level ${level} of 5`}>
      {Array.from({ length: level }, (_, i) => <Flame key={i} className="size-3.5 text-primary" />)}
    </span>
  );
}

export function SafetyBadge({ safety }: { safety: DishSafety }) {
  if (safety.level === 'unsafe') {
    return <Badge variant="destructive" className="gap-1"><ShieldAlert className="size-3" /> Contains {safety.allergens.map(humanize).join(', ').toLowerCase()}</Badge>;
  }
  if (safety.level === 'adjustable') {
    return <Badge variant="secondary" className="gap-1 bg-amber-500/15 text-amber-700 dark:text-amber-300"><ShieldCheck className="size-3" /> Can be made without {safety.allergens.map(humanize).join(', ').toLowerCase()}</Badge>;
  }
  return null;
}

/** One dish in the menu list. Dishes that cannot be made safe stay visible but dimmed, so the guest understands why. */
export function DishCard({ dish, safety, onOpen }: { dish: MenuDish; safety: DishSafety; onOpen: () => void }) {
  const blocked = !dish.available || safety.level === 'unsafe';
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn('flex w-full flex-col gap-2 rounded-2xl border bg-card p-4 text-left transition hover:shadow-md hover:shadow-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none', blocked && 'opacity-60')}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{dish.name}</p>
          {dish.description && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{dish.description}</p>}
        </div>
        <Money minor={dish.priceMinor} className="shrink-0 font-semibold tabular-nums" />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <SpiceLevel level={dish.spiceLevel} />
        {dish.prepMinutes && <span>{dish.prepMinutes} min</span>}
        {dish.suitableDiets.map((d) => <Badge key={d} variant="outline" className="font-normal">{humanize(d)}</Badge>)}
        {!dish.available && <Badge variant="secondary">Sold out</Badge>}
        <SafetyBadge safety={safety} />
      </div>
    </button>
  );
}
