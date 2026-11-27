'use client';

import { Check, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parsePrice, priceText } from '@/lib/format';

interface PriceEditorProps {
  name: string;
  priceMinor: number;
  currency?: string;
  pending: boolean;
  /** Calls `done` once the new price is saved. */
  onSave: (priceMinor: number, done: () => void) => void;
}

/** The price on a dish card: press it, type the new one, press Enter. */
export function PriceEditor({ name, priceMinor, currency, pending, onSave }: PriceEditorProps) {
  const [draft, setDraft] = useState<string | null>(null);

  if (draft === null) {
    return (
      <Button variant="ghost" size="sm" className="-mr-2 shrink-0 gap-1.5 text-base font-semibold tabular-nums" aria-label={`Change price of ${name}`} onClick={() => setDraft(priceText(priceMinor))}>
        <Money minor={priceMinor} currency={currency} /> <Pencil className="size-3.5 text-muted-foreground" />
      </Button>
    );
  }

  const next = parsePrice(draft);
  return (
    <form
      className="flex shrink-0 items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        if (next === null) return;
        if (next === priceMinor) return setDraft(null);
        onSave(next, () => setDraft(null));
      }}
    >
      <Input
        autoFocus
        inputMode="decimal"
        className="h-8 w-24 text-right tabular-nums"
        aria-label={`New price of ${name}`}
        aria-invalid={next === null || undefined}
        value={draft}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
      />
      <LoadingButton type="submit" size="icon-sm" aria-label={`Save price of ${name}`} loading={pending} disabled={next === null}><Check /></LoadingButton>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Keep the old price" onClick={() => setDraft(null)}><X /></Button>
    </form>
  );
}
