'use client';

import { BellRing, Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import type { CallRequest, ServiceCatalogItem } from '@/api';
import { DishPhoto } from '@/components/shared/dish-photo';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useCallStaff, useServiceItems } from '@/hooks/use-guest-data';

export function ServiceCatalog({ requests }: { requests: CallRequest[] }) {
  const catalog = useServiceItems();
  const [selected, setSelected] = useState<ServiceCatalogItem | null>(null);
  return (
    <QueryBoundary query={catalog}>
      {({ currencyCode, items }) => (
        <>
          {[...new Set(items.map((item) => item.category))].map((category) => (
            <section key={category} className="space-y-3" aria-label={category}>
              <h2 className="text-lg font-semibold tracking-tight">{category}</h2>
              <div className="space-y-3">
                {items.filter((item) => item.category === category).map((item) => {
                  const pending = requests.find((request) => request.itemKey === item.key && !request.resolvedAt);
                  return (
                    <button key={item.key} type="button" onClick={() => setSelected(item)} aria-label={`Request ${item.name}`} className="flex w-full items-start gap-3 rounded-2xl border bg-card p-4 text-left transition hover:shadow-md hover:shadow-primary/10 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                      <DishPhoto src={item.imagePath} name={item.name} className="size-20 shrink-0 rounded-xl" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{item.name}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">{item.description}</span>
                        {pending ? <Badge variant="secondary" className="mt-2">{pending.quantity} requested · {pending.claimedAt ? 'On the way' : 'Waiting'}</Badge> : <span className="mt-2 block text-xs text-primary">Tap to request <span aria-hidden>→</span></span>}
                      </span>
                      <ItemPrice minor={item.unitPriceMinor} currency={currencyCode} />
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          <Sheet open={selected !== null} onOpenChange={(open) => !open && setSelected(null)}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
              {selected && <RequestItem key={selected.key} item={items.find((item) => item.key === selected.key) ?? selected} currency={currencyCode} pending={requests.find((request) => request.itemKey === selected.key && !request.resolvedAt)} onDone={() => setSelected(null)} />}
            </SheetContent>
          </Sheet>
        </>
      )}
    </QueryBoundary>
  );
}

function ItemPrice({ minor, currency }: { minor: number; currency: string }) {
  return minor === 0
    ? <span className="shrink-0 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">Free</span>
    : <Money minor={minor} currency={currency} className="shrink-0 font-semibold tabular-nums" />;
}

function RequestItem({ item, currency, pending, onDone }: { item: ServiceCatalogItem; currency: string; pending?: CallRequest; onDone: () => void }) {
  const call = useCallStaff();
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const amount = Number(quantity);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 100;
  return (
    <>
      <SheetHeader>
        <SheetTitle>{item.name}</SheetTitle>
        <SheetDescription>{item.description}</SheetDescription>
      </SheetHeader>
      <form className="space-y-5 px-4 pb-6" onSubmit={(event) => {
        event.preventDefault();
        if (!valid || pending || call.isPending) return;
        call.mutate({ itemKey: item.key, expectedUnitPriceMinor: item.unitPriceMinor, quantity: amount, note: note.trim() || undefined }, { onSuccess: onDone });
      }}>
        <DishPhoto src={item.imagePath} name={item.name} className="aspect-square w-full rounded-2xl" />
        <div className="flex items-center justify-between text-sm"><span>Each</span><ItemPrice minor={item.unitPriceMinor} currency={currency} /></div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="service-item-quantity" className="text-sm font-medium">Quantity</label>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="icon" aria-label="Fewer" disabled={!valid || amount <= 1} onClick={() => setQuantity(String(amount - 1))}><Minus /></Button>
            <Input id="service-item-quantity" type="number" inputMode="numeric" min={1} max={100} step={1} required className="w-16 text-center" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
            <Button type="button" variant="outline" size="icon" aria-label="More" disabled={!valid || amount >= 100} onClick={() => setQuantity(String(amount + 1))}><Plus /></Button>
          </div>
        </div>
        <label className="block space-y-1.5 text-sm font-medium"><span>Details (optional)</span><Textarea value={note} maxLength={300} placeholder="Anything your waiter should know?" onChange={(event) => setNote(event.target.value)} /></label>
        <div className="flex items-center justify-between border-t pt-4 font-semibold"><span>Total</span><ItemPrice minor={valid ? item.unitPriceMinor * amount : item.unitPriceMinor} currency={currency} /></div>
        <p className="text-xs text-muted-foreground">{item.unitPriceMinor === 0 ? 'Complimentary for your table. No charge will be added.' : 'Added to your final bill after delivery. Branch tax and service charges apply as usual.'}</p>
        {pending && <p role="status" className="rounded-xl bg-primary/5 p-3 text-sm">You already requested {pending.quantity}. {pending.claimedAt ? 'Your waiter is on the way.' : 'Your waiter has been notified.'}</p>}
        <LoadingButton type="submit" className="w-full" loading={call.isPending} disabled={!valid || !!pending}><BellRing />{pending ? 'Already requested' : 'Send request'}</LoadingButton>
      </form>
    </>
  );
}
