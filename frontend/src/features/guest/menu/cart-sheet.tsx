'use client';

import { AlertTriangle, CloudOff, Minus, Plus, Send, ShoppingBasket, Trash2, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Money } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ROUTES } from '@/config/routes';
import { useOnline } from '@/hooks/use-online';
import { cn } from '@/lib/utils';
import { MAX_LINE_QUANTITY, selectCartCount, selectCartTotal, useCartStore, type CartLine } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';

/** The floating "view order" bar and the sheet it opens. It also opens by itself when an order comes back refused. */
export function CartBar() {
  const [open, setOpen] = useState(false);
  const count = useCartStore(selectCartCount);
  const total = useCartStore(selectCartTotal);
  const notice = useCartStore((s) => s.notice);
  if (count === 0 && !open) return null;

  return (
    <>
      <div className="fixed inset-x-0 bottom-16 z-20 mx-auto max-w-2xl px-4">
        <Button size="lg" className={cn('h-12 w-full justify-between text-base shadow-lg shadow-primary/30', notice && 'bg-amber-600 hover:bg-amber-600/90')} onClick={() => setOpen(true)}>
          <span className="flex items-center gap-2">{notice ? <AlertTriangle /> : <ShoppingBasket />} {notice ? 'Check your order' : 'View order'} ({count})</span>
          <Money minor={total} />
        </Button>
      </div>
      <CartSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

function CartSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const online = useOnline();
  const lines = useCartStore((s) => s.lines);
  const notice = useCartStore((s) => s.notice);
  const total = useCartStore(selectCartTotal);
  const [note, setNote] = useState('');
  const blocked = lines.some((l) => l.issue?.kind === 'unavailable');

  const send = () => {
    const sessionId = useGuestStore.getState().join?.session.id;
    if (!sessionId || !useCartStore.getState().queue(sessionId, note.trim() || undefined)) return;
    setNote('');
    onOpenChange(false);
    router.push(ROUTES.guest.orders);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto rounded-t-3xl sm:mx-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="text-xl">Your order</SheetTitle>
          <SheetDescription>A waiter confirms it, then the kitchen starts cooking.</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {notice && (
            <div role="alert" className="flex items-start gap-2 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p className="flex-1">{notice.message}</p>
              <Button variant="ghost" size="icon-sm" aria-label="Dismiss" onClick={() => useCartStore.getState().dismissNotice()}><X /></Button>
            </div>
          )}
          <ul className="divide-y rounded-xl border">
            {lines.map((line) => <CartRow key={line.key} line={line} />)}
          </ul>
          <Input placeholder="Anything for the whole order? (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex items-center justify-between text-base font-semibold">
            <span>Subtotal</span>
            <Money minor={total} />
          </div>
          {!online && (
            <p role="status" className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
              <CloudOff className="size-4 shrink-0" /> You are offline. Your order is kept on this phone and sent as soon as you are connected.
            </p>
          )}
          <Button size="lg" className="h-12 w-full text-base" disabled={lines.length === 0 || blocked} onClick={send}>
            <Send /> {online ? 'Send order' : 'Send when connected'}
          </Button>
          <p className="text-center text-xs text-muted-foreground">{blocked ? 'Remove the dishes marked unavailable to send.' : 'Tax and service charge are added on the bill.'}</p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function CartRow({ line }: { line: CartLine }) {
  const { changeQuantity, remove } = useCartStore.getState();
  const unavailable = line.issue?.kind === 'unavailable';
  return (
    <li className={cn('flex items-center justify-between gap-3 px-3 py-3', unavailable && 'bg-destructive/5')}>
      <div className="min-w-0">
        <p className={cn('font-medium', unavailable && 'text-muted-foreground line-through')}>{line.name}</p>
        {line.omissions.length > 0 && <p className="text-xs text-muted-foreground">No {line.omissions.map((o) => o.name).join(', ')}</p>}
        {line.note && <p className="text-xs text-muted-foreground">“{line.note}”</p>}
        {unavailable && <p className="text-xs font-medium text-destructive">No longer available</p>}
        <p className="text-sm text-muted-foreground">
          {line.issue?.kind === 'repriced' && (
            <span className="mr-1.5 text-amber-700 dark:text-amber-300">
              Was <Money minor={line.issue.previousPriceMinor * line.quantity} className="line-through" />, now
            </span>
          )}
          <Money minor={line.priceMinor * line.quantity} />
        </p>
      </div>
      <div className="flex items-center gap-1">
        {!unavailable && (
          <>
            <Button variant="ghost" size="icon-sm" aria-label={`Remove one ${line.name}`} onClick={() => changeQuantity(line.key, -1)}>{line.quantity === 1 ? <Trash2 /> : <Minus />}</Button>
            <span className="w-6 text-center tabular-nums">{line.quantity}</span>
            <Button variant="ghost" size="icon-sm" aria-label={`Add one ${line.name}`} disabled={line.quantity >= MAX_LINE_QUANTITY} onClick={() => changeQuantity(line.key, 1)}><Plus /></Button>
          </>
        )}
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${line.name}`} onClick={() => remove(line.key)}><Trash2 className="text-destructive" /></Button>
      </div>
    </li>
  );
}
