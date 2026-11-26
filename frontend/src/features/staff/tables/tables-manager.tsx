'use client';

import { Armchair, LayoutGrid, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { LoadingButton } from '@/components/shared/loading-button';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { TableTile } from '@/components/shared/table-model/table-tile';
import { Button } from '@/components/ui/button';
import { AreaFormDialog } from '@/features/staff/tables/area-form-dialog';
import { PrintSheet } from '@/features/staff/tables/print-sheet';
import { centreOf, QrReveal, type QrTarget } from '@/features/staff/tables/qr-reveal';
import { TableFormDialog } from '@/features/staff/tables/table-form-dialog';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useFloor, useFloorAdmin } from '@/hooks/use-staff-data';
import type { Floor, FloorTable } from '@/api';

type Area = Floor['areas'][number];
type Editor =
  | { kind: 'new-area' }
  | { kind: 'rename-area'; area: Area }
  | { kind: 'new-table'; areaId: string }
  | { kind: 'edit-table'; table: FloorTable };

/** "T9" after "T8": the first free number following the highest one in use. */
const nextLabel = (tables: FloorTable[]): string =>
  `T${Math.max(0, ...tables.map((t) => Number(/^T(\d+)$/.exec(t.label)?.[1] ?? 0))) + 1}`;

export function TablesManager() {
  const { branchId, restaurant } = useStaffContext();
  const floor = useFloor(branchId);
  return (
    <QueryBoundary query={floor} rows={4}>
      {(data) => (branchId ? <Manager branchId={branchId} restaurantName={restaurant?.name ?? ''} areas={data.areas} /> : null)}
    </QueryBoundary>
  );
}

function Manager({ branchId, restaurantName, areas }: { branchId: string; restaurantName: string; areas: Area[] }) {
  const actions = useFloorAdmin(branchId);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [qr, setQr] = useState<QrTarget | null>(null);
  const [printing, setPrinting] = useState(false);
  const stopPrinting = useCallback(() => setPrinting(false), []);

  const tables = areas.flatMap((a) => a.tables);
  const shown = tables.find((t) => t.id === qr?.tableId);
  const close = () => setEditor(null);
  const showQr = (table: { id: string; label: string }, from: Element) => setQr({ tableId: table.id, label: table.label, origin: centreOf(from) });

  return (
    <>
      <div className="space-y-6 print:hidden">
        <PageHeader
          title="Tables & QR codes"
          description="Add or remove tables as your room changes. Every table gets its own QR code: press a table to show it."
          actions={
            <>
              <Button variant="outline" disabled={tables.length === 0 || printing} onClick={() => setPrinting(true)}><Printer /> Print cards</Button>
              <Button variant="outline" onClick={() => setEditor({ kind: 'new-area' })}><Plus /> Add area</Button>
              <Button disabled={areas.length === 0} onClick={() => setEditor({ kind: 'new-table', areaId: areas[0].id })}><Armchair /> Add table</Button>
            </>
          }
        />
        {areas.length === 0 && <EmptyState icon={LayoutGrid} title="No areas yet" description="Start by adding an area, then put tables in it." />}
        {areas.map((area, index) => (
          <FadeIn key={area.id} index={index} className="space-y-3">
            <section aria-label={area.name} className="space-y-3">
              <div className="flex items-center gap-1">
                <h2 className="text-lg font-semibold">{area.name}</h2>
                <span className="mr-2 text-sm text-muted-foreground">{area.tables.length} table{area.tables.length === 1 ? '' : 's'}</span>
                <Button variant="ghost" size="icon-sm" aria-label={`Rename area ${area.name}`} onClick={() => setEditor({ kind: 'rename-area', area })}><Pencil /></Button>
                {area.tables.length === 0 && (
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="icon-sm" aria-label={`Remove area ${area.name}`}><Trash2 className="text-destructive" /></Button>}
                    title={`Remove the area ${area.name}?`}
                    description="It disappears from the floor plan."
                    confirmLabel="Remove area"
                    destructive
                    onConfirm={() => actions.removeArea.mutate(area.id)}
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {area.tables.map((table) => (
                  <TableTile
                    key={table.id}
                    table={table}
                    actionLabel="Show QR code"
                    onPress={(element) => showQr(table, element)}
                    footer={
                      <div className="flex">
                        <Button variant="ghost" size="icon-sm" aria-label={`Edit table ${table.label}`} onClick={() => setEditor({ kind: 'edit-table', table })}><Pencil /></Button>
                        <RemoveTable table={table} pending={actions.removeTable.isPending} onRemove={() => actions.removeTable.mutate(table.id)} />
                      </div>
                    }
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setEditor({ kind: 'new-table', areaId: area.id })}
                  aria-label={`Add a table to ${area.name}`}
                  className="flex min-h-44 flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:bg-primary/5 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Plus className="size-7" /> Add table
                </button>
              </div>
            </section>
          </FadeIn>
        ))}
      </div>

      {printing && <PrintSheet branchId={branchId} restaurantName={restaurantName} onDone={stopPrinting} />}

      <QrReveal
        target={qr}
        canReplace
        onClose={() => setQr(null)}
        actions={shown && (
          <>
            <Button variant="outline" size="sm" onClick={() => { setQr(null); setEditor({ kind: 'edit-table', table: shown }); }}><Pencil /> Edit table</Button>
            <RemoveTable table={shown} withText pending={actions.removeTable.isPending} onRemove={() => actions.removeTable.mutate(shown.id, { onSuccess: () => setQr(null) })} />
          </>
        )}
      />

      {editor?.kind === 'new-area' && (
        <AreaFormDialog title="Add an area" submitLabel="Add area" pending={actions.createArea.isPending} onClose={close}
          onSubmit={(name) => actions.createArea.mutate({ name }, { onSuccess: close })} />
      )}
      {editor?.kind === 'rename-area' && (
        <AreaFormDialog title="Rename area" submitLabel="Save" initialName={editor.area.name} pending={actions.renameArea.isPending} onClose={close}
          onSubmit={(name) => actions.renameArea.mutate({ areaId: editor.area.id, name }, { onSuccess: close })} />
      )}
      {editor?.kind === 'new-table' && (
        <TableFormDialog
          title="Add a table"
          description="Its QR code is created as soon as you save."
          submitLabel="Add table and create QR code"
          areas={areas}
          initial={{ areaId: editor.areaId, label: nextLabel(tables) }}
          pending={actions.createTable.isPending}
          onClose={close}
          onSubmit={(areaId, body, from) => {
            const origin = centreOf(from);
            actions.createTable.mutate({ areaId, body }, {
              onSuccess: (created) => {
                close();
                setQr({ tableId: created.id, label: created.label, origin });
              },
            });
          }}
        />
      )}
      {editor?.kind === 'edit-table' && (
        <TableFormDialog
          title={`Edit table ${editor.table.label}`}
          description="The QR code stays the same, so printed cards keep working."
          submitLabel="Save changes"
          areas={areas}
          initial={{ areaId: editor.table.floorAreaId, label: editor.table.label, seats: editor.table.seats, shape: editor.table.shape }}
          pending={actions.updateTable.isPending}
          onClose={close}
          onSubmit={(areaId, values) => actions.updateTable.mutate({ tableId: editor.table.id, body: { ...values, floorAreaId: areaId } }, { onSuccess: close })}
        />
      )}
    </>
  );
}

function RemoveTable({ table, pending, withText = false, onRemove }: { table: FloorTable; pending: boolean; withText?: boolean; onRemove: () => void }) {
  const seated = table.sessionId !== null;
  const label = `Remove table ${table.label}`;
  if (seated) {
    return (
      <Button variant="ghost" size={withText ? 'sm' : 'icon-sm'} disabled aria-label={`${label} (close the table first)`} title="Close the table before removing it">
        <Trash2 /> {withText && 'Close the table to remove it'}
      </Button>
    );
  }
  return (
    <ConfirmDialog
      trigger={
        <LoadingButton variant="ghost" size={withText ? 'sm' : 'icon-sm'} loading={pending} aria-label={label}>
          <Trash2 className="text-destructive" /> {withText && 'Remove'}
        </LoadingButton>
      }
      title={`${label}?`}
      description="Its QR code stops working and its picture is deleted. Past orders and reports are kept."
      confirmLabel="Remove table"
      destructive
      onConfirm={onRemove}
    />
  );
}
