'use client';

import { LayoutGrid } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/shared/empty-state';
import { FadeIn } from '@/components/shared/fade-in';
import { PageHeader } from '@/components/shared/page-header';
import { QueryBoundary } from '@/components/shared/query-boundary';
import { TableStatusBadge } from '@/components/shared/status-badge';
import { TABLE_STATUSES } from '@tablesync/contracts';
import { TableCard } from '@/features/staff/floor/table-card';
import { TableSheet } from '@/features/staff/floor/table-sheet';
import { useStaffContext } from '@/hooks/use-staff-context';
import { useFloor } from '@/hooks/use-staff-data';

export function FloorBoard() {
  const { branchId } = useStaffContext();
  const floor = useFloor(branchId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Floor" description="Every table and what it needs right now. Tap a table to seat guests, run the bill or close it." />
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
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                    {area.tables.map((table) => (
                      <TableCard key={table.id} table={table} onSelect={() => setSelectedId(table.id)} />
                    ))}
                  </div>
                </FadeIn>
              ))}
              {branchId && <TableSheet table={selected} branchId={branchId} onClose={() => setSelectedId(null)} />}
            </>
          );
        }}
      </QueryBoundary>
    </>
  );
}
