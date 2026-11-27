'use client';

import { Minus, Plus, ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { CodeChips } from '@/components/shared/allergen-chips';
import { DishPhoto } from '@/components/shared/dish-photo';
import { Money } from '@/components/shared/money';
import { SpiceLevel } from '@/components/shared/spice-level';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SafetyBadge } from '@/features/guest/menu/dish-card';
import type { DishSafety } from '@/features/guest/dish-safety';
import { MAX_LINE_QUANTITY, useCartStore } from '@/stores/cart-store';
import type { MenuDish } from '@/api';

/** Dish details, the ingredients the guest may leave out, and the add-to-cart control. */
export function DishSheet({ dish, safety, guestAllergens, onClose }: { dish: MenuDish | null; safety: DishSafety | null; guestAllergens: string[]; onClose: () => void }) {
  return (
    <Sheet open={dish !== null} onOpenChange={(open) => !open && onClose()}>
      {/* initialFocus off: focusing the note field on open would pop the phone keyboard up just for looking at a dish. */}
      <SheetContent side="bottom" initialFocus={false} className="max-h-[90vh] overflow-y-auto rounded-t-3xl sm:mx-auto sm:max-w-lg">
        {dish && safety && <DishForm key={dish.id} dish={dish} safety={safety} guestAllergens={guestAllergens} onDone={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function DishForm({ dish, safety, guestAllergens, onDone }: { dish: MenuDish; safety: DishSafety; guestAllergens: string[]; onDone: () => void }) {
  const add = useCartStore((s) => s.add);
  // Ingredients that would hurt this guest start out removed; the guest can see and change that.
  const [omitted, setOmitted] = useState<string[]>(safety.omissions);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const unavailable = !dish.available || safety.level === 'unsafe';
  const stillConflicts = safety.level === 'adjustable' && safety.omissions.some((id) => !omitted.includes(id));

  const toggle = (id: string) => setOmitted((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  return (
    <>
      {dish.imagePath && <DishPhoto src={dish.imagePath} name={dish.name} className="aspect-video w-full shrink-0 rounded-t-3xl" />}
      <SheetHeader>
        <SheetTitle className="pr-8 text-xl">{dish.name}</SheetTitle>
        <SheetDescription>{dish.description}</SheetDescription>
      </SheetHeader>
      <div className="space-y-5 px-4 pb-6">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <Money minor={dish.priceMinor} className="text-lg font-semibold text-foreground" />
          <SpiceLevel level={dish.spiceLevel} />
          {dish.caloriesKcal && <span>{dish.caloriesKcal} kcal</span>}
          {dish.serves > 1 && <span>Serves {dish.serves}</span>}
        </div>
        <SafetyBadge safety={safety} />
        {safety.dietWarnings.length > 0 && <p className="text-sm text-amber-700 dark:text-amber-300">Not suitable for: {safety.dietWarnings.join(', ').toLowerCase().replaceAll('_', ' ')}</p>}
        <CodeChips codes={dish.allergens.map((a) => a.code)} danger={guestAllergens} emptyLabel="No common allergens" />

        <section className="space-y-2">
          <h3 className="text-sm font-medium">Ingredients</h3>
          <ul className="divide-y rounded-xl border">
            {dish.ingredients.map((ing) => (
              <li key={ing.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className={omitted.includes(ing.id) ? 'text-muted-foreground line-through' : undefined}>
                  {ing.name}
                  {ing.allergens.length > 0 && <span className="ml-2 text-xs text-muted-foreground">{ing.allergens.join(', ').toLowerCase().replaceAll('_', ' ')}</span>}
                </span>
                {ing.isRemovable && (
                  <Label className="flex items-center gap-2 text-xs font-normal">
                    <Checkbox checked={omitted.includes(ing.id)} onCheckedChange={() => toggle(ing.id)} /> Leave out
                  </Label>
                )}
              </li>
            ))}
          </ul>
        </section>

        <Input placeholder="Note for the kitchen (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 rounded-xl border p-1">
            <Button variant="ghost" size="icon" aria-label="Fewer" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}><Minus /></Button>
            <span className="w-8 text-center font-medium tabular-nums" aria-live="polite">{quantity}</span>
            <Button variant="ghost" size="icon" aria-label="More" disabled={quantity >= MAX_LINE_QUANTITY} onClick={() => setQuantity(quantity + 1)}><Plus /></Button>
          </div>
          <Button
            size="lg"
            className="h-11 flex-1 text-base"
            disabled={unavailable || stillConflicts}
            onClick={() => {
              add({
                dishId: dish.id,
                name: dish.name,
                priceMinor: dish.priceMinor,
                quantity,
                note: note.trim() || undefined,
                omissions: dish.ingredients.filter((i) => omitted.includes(i.id)).map((i) => ({ id: i.id, name: i.name })),
              });
              onDone();
            }}
          >
            <ShoppingBasket /> {!dish.available ? 'Sold out' : safety.level === 'unsafe' ? 'Not safe for you' : stillConflicts ? 'Leave out the flagged ingredient' : 'Add to order'}
          </Button>
        </div>
      </div>
    </>
  );
}
