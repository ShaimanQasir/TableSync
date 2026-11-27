'use client';

import { Lock, Receipt } from 'lucide-react';
import { billingApi } from '@/api';
import { BillSummary } from '@/components/shared/bill-summary';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { LoadingButton } from '@/components/shared/loading-button';
import { Money } from '@/components/shared/money';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { ToneBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useBill } from '@/hooks/use-staff-data';
import { humanize } from '@/lib/format';
import type { Payment } from '@/api';

const STATE_TONE = { PENDING: 'warning', CONFIRMED: 'success', FAILED: 'danger' } as const;

/** The bill of one table as the waiter manages it: open, lock, and confirm or reject payments that need a human. */
export function BillPanel({ sessionId, billId, branchId }: { sessionId: string; billId: string | null; branchId: string }) {
  const refresh = [keys.session(sessionId), keys.floor(branchId), ...(billId ? [keys.bill(billId)] : [])];
  const open = useAction(() => billingApi.open(sessionId), refresh);
  const lock = useAction((id: string) => billingApi.lock(id), refresh);
  const confirm = useAction(billingApi.confirmPayment, refresh);
  const fail = useAction((v: { paymentId: string; reason: string }) => billingApi.failPayment(v.paymentId, v.reason), refresh);
  const bill = useBill(billId);

  if (!billId) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">Open the bill when the table is ready to pay. Guests can then claim their dishes.</p>
        <LoadingButton loading={open.isPending} onClick={() => open.mutate()}><Receipt /> Open bill</LoadingButton>
      </div>
    );
  }

  return (
    <QueryBoundary query={bill} rows={2}>
      {(data) => (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <ToneBadge tone={data.status === 'PAID' ? 'success' : data.status === 'LOCKED' ? 'warning' : 'info'}>{humanize(data.status)}</ToneBadge>
            {data.status === 'OPEN' && (
              <LoadingButton size="sm" loading={lock.isPending} onClick={() => lock.mutate(data.id)}><Lock /> Lock bill</LoadingButton>
            )}
          </div>
          <BillSummary bill={data} />
          {data.status !== 'OPEN' && <LoadingButton variant="outline" loading={open.isPending} onClick={() => open.mutate()}><Receipt /> Open bill for new items and extras</LoadingButton>}
          {data.payments.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Payments</h4>
              <ul className="space-y-2">
                {data.payments.map((p) => (
                  <PaymentRow key={p.id} payment={p} busy={confirm.isPending || fail.isPending} onConfirm={() => confirm.mutate(p.id)} onFail={(reason) => fail.mutate({ paymentId: p.id, reason })} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </QueryBoundary>
  );
}

function PaymentRow({ payment, busy, onConfirm, onFail }: { payment: Payment; busy: boolean; onConfirm: () => void; onFail: (reason: string) => void }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-xl border p-3 text-sm">
      <div className="space-y-0.5">
        <p className="font-medium"><Money minor={payment.amountMinor} /> <span className="font-normal text-muted-foreground">{humanize(payment.method)}</span></p>
        <ToneBadge tone={STATE_TONE[payment.state]}>{humanize(payment.state)}</ToneBadge>
      </div>
      {payment.state === 'PENDING' && (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={onConfirm}>Confirm</Button>
          <ConfirmDialog
            trigger={<Button size="sm" variant="outline" disabled={busy}>Reject</Button>}
            title="Reject this payment?"
            description="The guest will see it as failed and can try again."
            reasonLabel="Reason (for example, no cash received)"
            confirmLabel="Reject payment"
            destructive
            onConfirm={onFail}
          />
        </div>
      )}
    </li>
  );
}
