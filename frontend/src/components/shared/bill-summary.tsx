import { Money } from '@/components/shared/money';
import { Progress } from '@/components/ui/progress';
import { basisPoints } from '@/lib/format';
import type { Bill, BillGuestShare } from '@/api';

/** The totals of a bill and what each guest owes, shared by the waiter's and the guest's screens. */
export function BillSummary({ bill, highlightGuestId }: { bill: Bill; highlightGuestId?: string }) {
  const settledPercent = bill.totals.totalMinor > 0 ? Math.min(100, Math.round((bill.paidMinor / bill.totals.totalMinor) * 100)) : 0;
  return (
    <div className="space-y-4">
      {bill.serviceRequests.length > 0 && (
        <section className="space-y-2" aria-label="Service request charges">
          <h3 className="text-sm font-semibold">Service requests</h3>
          <ul className="divide-y rounded-xl border">
            {bill.serviceRequests.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span>{request.quantity} × {request.name}<span className="block text-xs text-muted-foreground">{bill.guests.find((g) => g.guestId === request.guestId)?.displayName || 'Requesting guest'}</span></span>
                <Money minor={request.lineMinor} />
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">These charges are assigned to the guest who requested them.</p>
        </section>
      )}
      <dl className="space-y-1.5 text-sm">
        <Row label="Subtotal" minor={bill.totals.subtotalMinor} />
        <Row label={`Service charge (${basisPoints(bill.serviceChargeBp)})`} minor={bill.totals.serviceMinor} />
        <Row label={`Tax (${basisPoints(bill.taxRateBp)})`} minor={bill.totals.taxMinor} />
        <div className="flex items-baseline justify-between border-t pt-2 text-base font-semibold">
          <dt>Total</dt>
          <dd><Money minor={bill.totals.totalMinor} /></dd>
        </div>
      </dl>
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>Paid <Money minor={bill.paidMinor} /></span>
          <span>Outstanding <Money minor={bill.outstandingMinor} /></span>
        </div>
        <Progress value={settledPercent} />
      </div>
      <ul className="divide-y rounded-xl border">
        {bill.guests.map((guest) => (
          <GuestRow key={guest.guestId} guest={guest} highlighted={guest.guestId === highlightGuestId} />
        ))}
      </ul>
    </div>
  );
}

function Row({ label, minor }: { label: string; minor: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd><Money minor={minor} /></dd>
    </div>
  );
}

function GuestRow({ guest, highlighted }: { guest: BillGuestShare; highlighted: boolean }) {
  return (
    <li className={`flex items-center justify-between gap-3 px-3 py-2.5 text-sm ${highlighted ? 'bg-brand/5' : ''}`}>
      <span className="font-medium">{guest.displayName || `Seat ${guest.seatNo}`}{highlighted && <span className="ml-1.5 text-xs font-normal text-brand">you</span>}</span>
      <span className="text-right">
        <Money minor={guest.dueMinor} className="font-medium tabular-nums" />
        {guest.outstandingMinor === 0 && guest.dueMinor > 0 ? (
          <span className="block text-xs text-success">Paid</span>
        ) : (
          guest.pendingMinor > 0 && <span className="block text-xs text-warning">Waiting for staff: <Money minor={guest.pendingMinor} /></span>
        )}
      </span>
    </li>
  );
}
