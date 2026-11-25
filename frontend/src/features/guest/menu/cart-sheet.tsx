'use client';

import { Minus, Plus, Send, ShoppingBasket, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { guestApi } from '@/api';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ROUTES } from '@/config/routes';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { MAX_LINE_QUANTITY, selectCartCount, selectCartTotal, useCartStore } from '@/stores/cart-store';

/** The floating "view order" bar and the sheet it opens. Sending is safe to repeat: the order keeps one identity until the server confirms it. */
export function CartBar() {
  const [open, setOpen] = useState(false);
  const count = useCartStore(selectCartCount);
  const total = useCartStore(selectCartTotal);
  if (count === 0 && !open) return null;

  return (
    <>
      <div className="fixed inset-x-0 bottom-16 z-20 mx-auto max-w-2xl px-4">
        <Button size="lg" className="h-12 w-full justify-between text-base shadow-lg shadow-primary/30" onClick={() => setOpen(true)}>
          <span className="flex items-center gap-2"><ShoppingBasket /> View order ({count})</span>
          <Money minor={total} />
        </Button>
      </div>
      <CartSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

function CartSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const lines = useCartStore((s) => s.lines);
  const total = useCartStore(selectCartTotal);
  const { changeQuantity, remove, beginSubmit, finishSubmit } = useCartStore.getState();
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);

  const send = useAction(
    () =>
      guestApi.submitOrder({
        clientUuid: beginSubmit(),
        note: note.trim() || undefined,
        items: lines.map((l) => ({ dishId: l.dishId, quantity: l.quantity, note: l.note, omissions: l.omissions.map((o) => o.id) })),
      }),
    [keys.guest.orders],
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl sm:mx-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-xl">Your order</SheetTitle>
          <SheetDescription>A waiter confirms it, then the kitchen starts cooking.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          <ul className="divide-y rounded-xl border">
            {lines.map((line) => (
              <li key={line.key} className="flex items-center justify-between gap-3 px-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{line.name}</p>
                  {line.omissions.length > 0 && <p className="text-xs text-muted-foreground">No {line.omissions.map((o) => o.name).join(', ')}</p>}
                  {line.note && <p className="text-xs text-muted-foreground">“{line.note}”</p>}
                  <Money minor={line.priceMinor * line.quantity} className="text-sm text-muted-foreground" />
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove one ${line.name}`} onClick={() => changeQuantity(line.key, -1)}>{line.quantity === 1 ? <Trash2 /> : <Minus />}</Button>
                  <span className="w-6 text-center tabular-nums">{line.quantity}</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Add one ${line.name}`} disabled={line.quantity >= MAX_LINE_QUANTITY} onClick={() => changeQuantity(line.key, 1)}><Plus /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${line.name}`} onClick={() => remove(line.key)}><Trash2 className="text-destructive" /></Button>
                </div>
              </li>
            ))}
          </ul>
          <Input placeholder="Anything for the whole order? (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          {failed && <p className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300" role="status">We could not confirm that your order arrived. Tap send again: it will not be ordered twice.</p>}
          <div className="flex items-center justify-between text-base font-semibold">
            <span>Subtotal</span>
            <Money minor={total} />
          </div>
          <LoadingButton
            size="lg"
            className="h-12 w-full text-base"
            loading={send.isPending}
            disabled={lines.length === 0}
            onClick={() =>
              send.mutate(undefined, {
                onSuccess: () => {
                  finishSubmit();
                  setFailed(false);
                  onOpenChange(false);
                  router.push(ROUTES.guest.orders);
                },
                onError: () => setFailed(true),
              })
            }
          >
            <Send /> Send order
          </LoadingButton>
          <p className="text-center text-xs text-muted-foreground">Tax and service charge are added on the bill.</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
