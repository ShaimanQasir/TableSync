import type { ReactNode } from 'react';
import { TableStatusBadge } from '@/components/shared/status-badge';
import { humanize } from '@/lib/format';
import { TableModel } from './table-model';
import type { FloorTable } from '@/api';

interface TableTileProps {
  table: FloorTable;
  /** What pressing the table does, said out loud for screen readers (for example "Show QR code"). */
  actionLabel: string;
  onPress: (element: Element) => void;
  /** Small buttons shown under the table (edit, remove, QR...). */
  footer?: ReactNode;
}

/** One table on a floor plan: the drawing is the button, with its live status and optional actions underneath. */
export function TableTile({ table, actionLabel, onPress, footer }: TableTileProps) {
  return (
    <div data-table-tile className="flex flex-col items-center gap-2 rounded-3xl border bg-card/60 p-3 transition-shadow hover:shadow-lg hover:shadow-primary/10">
      <button
        type="button"
        onClick={(event) => onPress(event.currentTarget)}
        aria-label={`Table ${table.label}, ${table.seats} seats, ${humanize(table.status)}. ${actionLabel}`}
        className="w-full max-w-52 flex-1 cursor-pointer rounded-2xl transition-transform hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:scale-95"
      >
        <TableModel label={table.label} seats={table.seats} shape={table.shape} status={table.status} />
      </button>
      <div className="flex items-center gap-2">
        <TableStatusBadge status={table.status} />
        {footer}
      </div>
    </div>
  );
}
