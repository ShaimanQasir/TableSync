'use client';

import { TABLE_STATUSES } from '@tablesync/contracts';
import { LayoutGrid, QrCode } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { TableStatusBadge } from '@/components/shared/status-badge';
import { TableTile } from '@/components/shared/table-model/table-tile';
import { Button } from '@/components/ui/button';
import { TableSheet } from '@/features/staff/floor/table-sheet';
import { centreOf, QrReveal, type QrTarget } from '@/features/staff/tables/qr-reveal';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useFloor } from '@/hooks/use-staff-data';

export function FloorBoard() {
  const { branchId } = useStaffContext();
  const floor = useFloor(branchId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qr, setQr] = useState<QrTarget | null>(null);

  return (
    <>
      <PageHeader title="Floor" description="Every table and what it needs right now. Press a table to seat guests, run the bill or close it; the code button shows its QR code." />
      <QueryBoundary query={floor} rows={4}>
        {({ areas }) => {
          const filled = areas.filter((a) => a.tables.length > 0);
          const tables = filled.flatMap((a) => a.tables);
          const selected = tables.find((t) => t.id === selectedId) ?? null;
          if (tables.length === 0) return <EmptyState icon={LayoutGrid} title="No tables yet" description="Ask a manager to add tables in Tables & QR." />;
          return (
            <>
              <div className="flex flex-wrap gap-2">
                {TABLE_STATUSES.map((status) => (
                  <span key={status} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <TableStatusBadge status={status} /> {tables.filter((t) => t.status === status).length}
                  </span>
                ))}
              </div>
              {filled.map((area, index) => (
                <FadeIn key={area.id} index={index} className="space-y-3">
                  <h2 className="text-sm font-medium text-muted-foreground">{area.name}</h2>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                    {area.tables.map((table) => (
                      <TableTile
                        key={table.id}
                        table={table}
                        actionLabel="Manage table"
                        onPress={() => setSelectedId(table.id)}
                        footer={
                          <Button variant="ghost" size="icon-sm" aria-label={`QR code for table ${table.label}`} onClick={(event) => setQr({ tableId: table.id, label: table.label, origin: centreOf(event.currentTarget.closest('[data-table-tile]') ?? event.currentTarget) })}>
                            <QrCode />
                          </Button>
                        }
                      />
                    ))}
                  </div>
                </FadeIn>
              ))}
              {branchId && <TableSheet table={selected} branchId={branchId} onClose={() => setSelectedId(null)} />}
            </>
          );
        }}
      </QueryBoundary>
      <QrReveal target={qr} onClose={() => setQr(null)} />
    </>
  );
}
