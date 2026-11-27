'use client';

import { BellRing, DoorOpen, HandHelping, Receipt, Settings2, Wifi } from 'lucide-react';
import type { CallKind } from '@tablesync/contracts';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CopyButton } from '@/components/shared/copy-button';
import { CodeChips } from '@/components/shared/allergen-chips';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { PageHeader } from '@/components/shared/page-header';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ServiceCatalog } from '@/features/guest/help/service-catalog';
import { PreferencesDialog } from '@/features/guest/preferences-dialog';
import { useCallStaff, useGuestCalls, useGuestSession } from '@/hooks/use-guest-data';
import { formatTime, humanize } from '@/lib/format';
import { useCartStore } from '@/stores/cart-store';
import { useGuestStore } from '@/stores/guest-store';

const CALLS: { kind: CallKind; label: string; icon: typeof BellRing }[] = [
  { kind: 'BILL', label: 'Bring the bill', icon: Receipt },
  { kind: 'ASSISTANCE', label: 'I need help', icon: HandHelping },
];

export function HelpView() {
  const wifi = useGuestStore((s) => s.join?.branch.wifi);
  const call = useCallStaff();
  const calls = useGuestCalls();
  const session = useGuestSession();
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const amount = Number(quantity);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 100 && note.trim().length > 0;

  return (
    <>
      <PageHeader title="Service requests" description="Water and table essentials, brought right to your table. Choose an item to see its details and request it." />
      <ServiceCatalog requests={calls.data ?? []} />
      <details className="rounded-2xl border bg-card p-4">
        <summary className="cursor-pointer text-sm font-medium">Need something else?</summary>
        <form className="mt-4 space-y-4" onSubmit={(event) => {
          event.preventDefault();
          if (!valid || call.isPending) return;
          call.mutate({ kind: 'OTHER', quantity: amount, note: note.trim() }, { onSuccess: () => { setNote(''); setQuantity('1'); } });
        }}>
          <label className="block space-y-1.5 text-sm font-medium"><span>What would you like?</span><Textarea required maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Tell your waiter what you need" /></label>
          <label className="block space-y-1.5 text-sm font-medium"><span>Quantity</span><Input type="number" inputMode="numeric" min={1} max={100} step={1} required value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
          <p className="text-xs text-muted-foreground">For items outside this list, ask your waiter about pricing before delivery.</p>
          <LoadingButton type="submit" className="w-full" loading={call.isPending} disabled={!valid}><BellRing /> Send custom request</LoadingButton>
        </form>
      </details>
      <div className="grid grid-cols-2 gap-3">
        {CALLS.map(({ kind, label, icon: Icon }) => (
          <LoadingButton key={kind} variant="outline" className="h-20 flex-col gap-2 rounded-2xl text-sm" loading={call.isPending && call.variables?.kind === kind} disabled={call.isPending} onClick={() => call.mutate({ kind })}>
            <Icon className="size-6 text-brand" /> {label}
          </LoadingButton>
        ))}
      </div>

      <QueryBoundary query={calls} rows={1}>
        {(requests) => requests.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-base">Your requests</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {requests.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 border-b py-2 last:border-0">
                  <span>
                    {c.quantity} × {c.itemName ?? (c.kind === 'OTHER' ? c.note : c.kind === 'CUTLERY' ? 'Extra utensils' : humanize(c.kind))}
                    {(c.itemName || c.kind !== 'OTHER') && c.note && <span className="block text-xs text-muted-foreground">{c.note}</span>}
                    <span className="block text-xs text-muted-foreground">{formatTime(c.createdAt)}{c.claimedBy ? ` · ${c.claimedBy.fullName}` : ''}</span>
                    {(c.unitPriceMinor ?? c.quotedUnitPriceMinor) !== null && <span className="block text-xs">{(c.unitPriceMinor ?? c.quotedUnitPriceMinor) === 0 ? 'Free' : <><Money minor={c.quantity * (c.unitPriceMinor ?? c.quotedUnitPriceMinor ?? 0)} /> · {c.resolvedAt ? 'Added to final bill' : 'Pay on final bill'}</>}</span>}
                  </span>
                  <ToneBadge tone={c.resolvedAt ? 'success' : c.claimedAt ? 'info' : 'warning'}>{c.resolvedAt ? c.unitPriceMinor !== null ? 'Delivered' : 'Done' : c.claimedAt ? 'On the way' : 'Waiting'}</ToneBadge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        )}
      </QueryBoundary>

      {wifi?.ssid && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Wifi className="size-4 text-brand" /> Guest Wi-Fi</CardTitle></CardHeader>
          <CardContent className="flex items-center justify-between gap-3 text-sm">
            <div>
              <p className="font-medium">{wifi.ssid}</p>
              {wifi.password && <p className="font-mono text-muted-foreground">{wifi.password}</p>}
            </div>
            {wifi.password && <CopyButton value={wifi.password} label="Copy password" />}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="text-base">{session.data?.guest.displayName ?? 'About you'}</CardTitle>
          <PreferencesDialog trigger={<Button variant="outline" size="sm"><Settings2 /> Edit name and allergies</Button>} />
        </CardHeader>
        <CardContent className="space-y-2">
          <CodeChips codes={session.data?.guest.allergens ?? []} danger={session.data?.guest.allergens} emptyLabel="No allergies saved" />
          <CodeChips codes={session.data?.guest.diets ?? []} />
        </CardContent>
      </Card>

      <ConfirmDialog
        trigger={<Button variant="ghost" className="w-full text-muted-foreground"><DoorOpen /> Leave this table</Button>}
        title="Leave this table?"
        description="Your cart, and any order not sent yet, is cleared on this phone. Scan the QR code on the table again to rejoin, and your seat is kept."
        confirmLabel="Leave"
        onConfirm={() => {
          useCartStore.getState().reset();
          // The guest gate takes it from here, to the scanner.
          useGuestStore.getState().end();
        }}
      />
    </>
  );
}
