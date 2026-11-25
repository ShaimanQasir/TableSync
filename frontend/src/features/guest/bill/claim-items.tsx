'use client';

import { useMemo, useState } from 'react';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { Checkbox } from '@/components/ui/checkbox';
import { useClaimShares } from '@/hooks/use-guest-data';
import type { Bill } from '@/api';

/** The split: tick the dishes you ate. Dishes ticked by several people are shared equally between them. */
export function ClaimItems({ bill, guestId }: { bill: Bill; guestId: string }) {
  const save = useClaimShares();
  const saved = useMemo(() => new Set(bill.lines.filter((l) => l.claims.some((c) => c.guestId === guestId)).map((l) => l.orderItemId)), [bill.lines, guestId]);
  const [picked, setPicked] = useState<Set<string>>(saved);
  const editable = bill.status === 'OPEN';
  const changed = picked.size !== saved.size || [...picked].some((id) => !saved.has(id));

  const toggle = (id: string) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold">What did you have?</h2>
      <ul className="divide-y rounded-xl border">
        {bill.lines.map((line) => {
          const sharedWith = line.claims.filter((c) => c.guestId !== guestId).length;
          return (
            <li key={line.orderItemId}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-3 text-sm">
                <Checkbox checked={picked.has(line.orderItemId)} disabled={!editable} onCheckedChange={() => toggle(line.orderItemId)} aria-label={`I had ${line.dishName}`} />
                <span className="flex-1">
                  {line.quantity} × {line.dishName}
                  {sharedWith > 0 && <span className="block text-xs text-muted-foreground">Also claimed by {sharedWith} other{sharedWith > 1 ? 's' : ''}</span>}
                </span>
                <Money minor={line.lineMinor} className="tabular-nums" />
              </label>
            </li>
          );
        })}
      </ul>
      {editable ? (
        <LoadingButton className="w-full" loading={save.isPending} disabled={!changed} onClick={() => save.mutate({ billId: bill.id, claims: [...picked].map((orderItemId) => ({ orderItemId, weight: 1 })) })}>
          Save my share
        </LoadingButton>
      ) : (
        <p className="text-xs text-muted-foreground">The bill is locked, so shares can no longer change.</p>
      )}
    </section>
  );
}
