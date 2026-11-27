'use client';

import { DoorClosed, DoorOpen, KeyRound } from 'lucide-react';
import { floorApi } from '@/api';
import { CodeChips } from '@/components/shared/allergen-chips';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { CopyButton } from '@/components/shared/copy-button';
import { LoadingButton } from '@/components/shared/loading-button';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { TableStatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { BillPanel } from '@/features/staff/floor/bill-panel';
import { keys } from '@/hooks/query-keys';
import { useAction } from '@/hooks/use-action';
import { useSessionDetail } from '@/hooks/use-staff-data';
import { useStaffContext } from '@/hooks/use-staff-context';
import type { FloorTable } from '@/api';

/** Everything a waiter does for one table: seat the party, see who is there, run the bill, close the table. */
export function TableSheet({ table, branchId, onClose }: { table: FloorTable | null; branchId: string; onClose: () => void }) {
  return (
    <Sheet open={table !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        {table && (
          <>
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">Table {table.label} <TableStatusBadge status={table.status} /></SheetTitle>
              <SheetDescription>{table.seats} seats</SheetDescription>
            </SheetHeader>
            <div className="space-y-6 px-4 pb-6">
              {table.sessionId ? <OpenTable table={table} sessionId={table.sessionId} branchId={branchId} /> : <FreeTable table={table} branchId={branchId} />}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function FreeTable({ table, branchId }: { table: FloorTable; branchId: string }) {
  const open = useAction(floorApi.openTable, [keys.floor(branchId)]);
  const { branch } = useStaffContext();
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        This table is free. {branch?.selfOpenSessions ? 'It opens by itself when a guest scans its QR code; open it yourself to take an order for guests without a phone.' : 'Open it to get a join code the guests can use after scanning the QR code.'}
      </p>
      <LoadingButton loading={open.isPending} onClick={() => open.mutate(table.id)}><DoorOpen /> Open table</LoadingButton>
    </div>
  );
}

function OpenTable({ table, sessionId, branchId }: { table: FloorTable; sessionId: string; branchId: string }) {
  const session = useSessionDetail(sessionId);
  const close = useAction(floorApi.closeSession, [keys.floor(branchId), keys.session(sessionId)]);
  const { branch } = useStaffContext();

  return (
    <QueryBoundary query={session}>
      {(data) => (
        <>
          {branch && !branch.selfOpenSessions && (
            <section className="space-y-2 rounded-2xl border bg-accent/40 p-4">
              <p className="flex items-center gap-1.5 text-sm font-medium"><KeyRound className="size-4 text-primary" /> Join code</p>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-3xl font-semibold tracking-[0.3em]">{data.joinCode}</span>
                <CopyButton value={data.joinCode} />
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h3 className="text-sm font-medium">Guests ({data.guests.length})</h3>
            {data.guests.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nobody has joined yet.</p>
            ) : (
              <ul className="space-y-2">
                {data.guests.map((g) => (
                  <li key={g.id} className="rounded-xl border p-3">
                    <p className="text-sm font-medium">{g.displayName} <span className="font-normal text-muted-foreground">· seat {g.seatNo}</span></p>
                    <div className="mt-1.5 space-y-1">
                      <CodeChips codes={g.allergens} danger={g.allergens} />
                      <CodeChips codes={g.diets} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-medium">Bill</h3>
            <BillPanel sessionId={sessionId} billId={data.bills.at(-1)?.id ?? null} branchId={branchId} />
          </section>

          <ConfirmDialog
            trigger={<Button variant="outline" className="w-full"><DoorClosed /> Close table {table.label}</Button>}
            title={`Close table ${table.label}?`}
            description="Guests can still see their bill and receipt, but cannot order any more."
            confirmLabel="Close table"
            destructive
            pending={close.isPending}
            onConfirm={() => close.mutate(sessionId)}
          />
        </>
      )}
    </QueryBoundary>
  );
}
