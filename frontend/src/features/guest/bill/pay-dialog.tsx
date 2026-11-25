'use client';

import { PAYMENT_METHODS, type PaymentMethod } from '@tablesync/contracts';
import { Wallet } from 'lucide-react';
import { useState } from 'react';
import { guestApi } from '@/api';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { humanize } from '@/lib/format';

const TIP_PERCENTS = [0, 5, 10] as const;
const SANDBOX_CARDS = [
  { token: 'tok_success', label: 'Test card (approves)' },
  { token: 'tok_decline', label: 'Test card (declines)' },
] as const;

/** Pay my share. One idempotency key per attempt: a retry after a dropped connection returns the first result instead of charging twice. */
export function PayDialog({ billId, dueMinor }: { billId: string; dueMinor: number }) {
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [tipPercent, setTipPercent] = useState<number>(0);
  const [cardToken, setCardToken] = useState<string>(SANDBOX_CARDS[0].token);
  const [reference, setReference] = useState('');
  const [attemptKey, setAttemptKey] = useState(() => crypto.randomUUID());
  const tipMinor = Math.round((dueMinor * tipPercent) / 100);

  const pay = useAction(
    () =>
      guestApi.pay(
        {
          billId,
          method,
          tipMinor,
          cardToken: method === 'CARD' || method === 'WALLET' ? cardToken : undefined,
          reference: method === 'BANK_TRANSFER' ? reference.trim() : undefined,
        },
        attemptKey,
      ),
    [keys.guest.bills],
  );
  const needsReference = method === 'BANK_TRANSFER' && reference.trim().length < 3;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="lg" className="h-12 w-full text-base" />}><Wallet /> Pay my share</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pay <Money minor={dueMinor + tipMinor} /></DialogTitle>
          <DialogDescription>Your share <Money minor={dueMinor} />{tipMinor > 0 && <> plus a tip of <Money minor={tipMinor} /></>}.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">How would you like to pay?</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((m) => (
                <Button key={m} type="button" variant={method === m ? 'default' : 'outline'} aria-pressed={method === m} onClick={() => setMethod(m)}>{humanize(m)}</Button>
              ))}
            </div>
          </fieldset>
          {(method === 'CARD' || method === 'WALLET') && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Sandbox payments: no real money moves.</p>
              <div className="flex flex-wrap gap-2">
                {SANDBOX_CARDS.map((c) => (
                  <button key={c.token} type="button" aria-pressed={cardToken === c.token} onClick={() => setCardToken(c.token)}>
                    <Badge variant={cardToken === c.token ? 'default' : 'outline'} className="h-7 cursor-pointer px-3 text-sm font-normal">{c.label}</Badge>
                  </button>
                ))}
              </div>
            </div>
          )}
          {method === 'BANK_TRANSFER' && <Input placeholder="Transfer reference" maxLength={100} value={reference} onChange={(e) => setReference(e.target.value)} />}
          {(method === 'CASH' || method === 'BANK_TRANSFER') && <p className="text-xs text-muted-foreground">A waiter confirms this payment once they receive it.</p>}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Tip</legend>
            <div className="flex gap-2">
              {TIP_PERCENTS.map((p) => (
                <Button key={p} type="button" size="sm" variant={tipPercent === p ? 'default' : 'outline'} aria-pressed={tipPercent === p} onClick={() => setTipPercent(p)}>{p === 0 ? 'No tip' : `${p}%`}</Button>
              ))}
            </div>
          </fieldset>
          <LoadingButton
            size="lg"
            className="h-11 w-full text-base"
            loading={pay.isPending}
            disabled={needsReference}
            onClick={() =>
              pay.mutate(undefined, {
                // A declined card is a finished attempt too: the next try needs a fresh key, and the dialog stays open for it.
                onSuccess: (result) => {
                  if (result.state !== 'FAILED') setOpen(false);
                  setAttemptKey(crypto.randomUUID());
                },
              })
            }
          >
            Confirm payment
          </LoadingButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}
